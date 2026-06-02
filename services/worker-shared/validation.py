# SPDX-License-Identifier: AGPL-3.0-only
"""Pydantic-based message validation helpers for RabbitMQ consumers.

Every worker that receives JSON from a queue MUST validate before
acting on the payload — workers feed LLMs, run database writes, and
fan out to other workers, so a malformed (or hostile) message can
pivot directly into prompt injection, SQL state corruption, or alert
fan-out abuse.

This module provides:

* :func:`validate_or_deadletter` — single-call validate + DLQ helper that
  publishes parse failures to a dead-letter exchange and acks the
  source message so the queue does not back up on permanent errors.

Pydantic models in this codebase declare ``extra='forbid'`` via
``ConfigDict``; this is enforced by tests in
``services/worker-tests/test_validation.py``.
"""
from __future__ import annotations

import hashlib
import json
from typing import TypeVar

import aio_pika
import structlog
from pydantic import BaseModel, ValidationError

T = TypeVar("T", bound=BaseModel)

log = structlog.get_logger()

# Max raw body size accepted from any queue.  This is the outermost
# guard against memory exhaustion; per-field length caps live on the
# Pydantic models themselves.  256 KiB comfortably fits the largest
# legitimate observation (text excerpt + entity arrays + trace context).
MAX_MESSAGE_BYTES = 256 * 1024


class MessageTooLargeError(ValueError):
    """Raised when an incoming message body exceeds ``MAX_MESSAGE_BYTES``."""


def body_fingerprint(body: bytes) -> str:
    """Stable, non-reversible identifier safe to log on parse failure.

    Logging raw message bodies after a parse failure is a recurring
    source of secret leakage — credentials, PII, or LLM prompts often
    sit in the offending payload.  We surface only a hash so operators
    can correlate occurrences without exposing content.
    """
    return hashlib.sha256(body).hexdigest()[:16]


async def publish_dead_letter(
    channel: aio_pika.abc.AbstractChannel,
    *,
    source_queue: str,
    body: bytes,
    reason: str,
    headers: dict[str, object] | None = None,
) -> None:
    """Publish a malformed/poison message to its DLQ.

    The dead-letter exchange ``dlq.quarantine`` is declared at infra
    bootstrap (see ``infra/docker-compose/init/rabbitmq/definitions.json``).
    Routing key follows the convention ``<queue>.dead`` matching the
    existing queue-level ``x-dead-letter-routing-key``.
    """
    routing_key = f"{source_queue}.dead"
    error_headers: dict[str, object] = dict(headers or {})
    error_headers.setdefault("x-quarantine-reason", reason)
    error_headers.setdefault("x-quarantine-source", source_queue)
    error_headers.setdefault("x-quarantine-body-hash", body_fingerprint(body))

    exchange = await channel.get_exchange("dlq.quarantine")
    await exchange.publish(
        aio_pika.Message(
            body=body,
            content_type="application/json",
            delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            headers=error_headers,
        ),
        routing_key=routing_key,
    )


def validate_body(model: type[T], body: bytes) -> T:
    """Parse ``body`` into ``model`` with size + schema enforcement.

    Raises ``MessageTooLargeError`` if the body exceeds
    :data:`MAX_MESSAGE_BYTES`, ``ValidationError`` for schema failures,
    and ``json.JSONDecodeError`` for non-JSON payloads.
    """
    if len(body) > MAX_MESSAGE_BYTES:
        raise MessageTooLargeError(
            f"Message {len(body)} bytes exceeds limit {MAX_MESSAGE_BYTES}"
        )
    return model.model_validate_json(body)


async def validate_or_deadletter(
    model: type[T],
    body: bytes,
    *,
    channel: aio_pika.abc.AbstractChannel,
    source_queue: str,
    headers: dict[str, object] | None = None,
) -> T | None:
    """Validate ``body`` against ``model``; dead-letter on failure.

    Returns the parsed model on success.  Returns ``None`` when the
    message has been dead-lettered — caller should ack and return.

    Logs a hash of the body (never the raw payload) so operators can
    track repeated bad-actor traffic without leaking PII or secrets.
    """
    try:
        return validate_body(model, body)
    except MessageTooLargeError as exc:
        log.warning(
            "message.too_large",
            source_queue=source_queue,
            body_hash=body_fingerprint(body),
            size_bytes=len(body),
            limit=MAX_MESSAGE_BYTES,
        )
        await publish_dead_letter(
            channel,
            source_queue=source_queue,
            body=body,
            reason=f"too_large: {exc}",
            headers=headers,
        )
        return None
    except ValidationError as exc:
        # Use Pydantic's compact error count rather than full text so
        # we don't echo back attacker-supplied field values via logs.
        log.warning(
            "message.validation_failed",
            source_queue=source_queue,
            body_hash=body_fingerprint(body),
            error_count=len(exc.errors()),
            first_error_type=exc.errors()[0]["type"] if exc.errors() else "unknown",
        )
        await publish_dead_letter(
            channel,
            source_queue=source_queue,
            body=body,
            reason="schema_violation",
            headers=headers,
        )
        return None
    except json.JSONDecodeError:
        log.warning(
            "message.invalid_json",
            source_queue=source_queue,
            body_hash=body_fingerprint(body),
        )
        await publish_dead_letter(
            channel,
            source_queue=source_queue,
            body=body,
            reason="invalid_json",
            headers=headers,
        )
        return None
