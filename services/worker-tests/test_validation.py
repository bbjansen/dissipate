# SPDX-License-Identifier: AGPL-3.0-only
"""Unit tests for shared.validation — Pydantic + DLQ helpers."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock

import pytest
from pydantic import BaseModel, ConfigDict, Field

from shared.validation import (
    MAX_MESSAGE_BYTES,
    MessageTooLargeError,
    body_fingerprint,
    validate_body,
    validate_or_deadletter,
)


class _Sample(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(max_length=32)
    count: int = Field(ge=0, le=100)


def test_validate_body_accepts_well_formed() -> None:
    body = json.dumps({"name": "ok", "count": 1}).encode()
    obj = validate_body(_Sample, body)
    assert obj.name == "ok"
    assert obj.count == 1


def test_validate_body_rejects_oversize() -> None:
    body = b"x" * (MAX_MESSAGE_BYTES + 1)
    with pytest.raises(MessageTooLargeError):
        validate_body(_Sample, body)


def test_validate_body_rejects_extra_fields() -> None:
    """extra='forbid' is the project standard; it must surface as a parse failure."""
    from pydantic import ValidationError
    body = json.dumps({"name": "ok", "count": 1, "evil": "bonus"}).encode()
    with pytest.raises(ValidationError):
        validate_body(_Sample, body)


def test_body_fingerprint_is_stable() -> None:
    a = body_fingerprint(b"hello world")
    b = body_fingerprint(b"hello world")
    c = body_fingerprint(b"hello worldX")
    assert a == b
    assert a != c
    assert len(a) == 16  # First 16 chars of SHA-256 hex digest.


@pytest.mark.asyncio
async def test_validate_or_deadletter_returns_model_on_ok() -> None:
    channel = AsyncMock()
    body = json.dumps({"name": "ok", "count": 5}).encode()
    obj = await validate_or_deadletter(
        _Sample,
        body,
        channel=channel,
        source_queue="q.test",
    )
    assert obj is not None
    assert obj.name == "ok"
    channel.get_exchange.assert_not_called()


@pytest.mark.asyncio
async def test_validate_or_deadletter_publishes_on_validation_failure() -> None:
    channel = AsyncMock()
    dlq_exchange = AsyncMock()
    channel.get_exchange.return_value = dlq_exchange

    body = json.dumps({"name": "ok", "count": 999}).encode()  # count out of range
    obj = await validate_or_deadletter(
        _Sample,
        body,
        channel=channel,
        source_queue="q.test",
    )
    assert obj is None
    channel.get_exchange.assert_awaited_once_with("dlq.quarantine")
    dlq_exchange.publish.assert_awaited_once()
    # Routing key is q.test.dead per the queue's x-dead-letter-routing-key.
    args, kwargs = dlq_exchange.publish.call_args
    assert kwargs.get("routing_key") == "q.test.dead" or args[1] == "q.test.dead"


@pytest.mark.asyncio
async def test_validate_or_deadletter_dlqs_invalid_json() -> None:
    channel = AsyncMock()
    dlq_exchange = AsyncMock()
    channel.get_exchange.return_value = dlq_exchange

    obj = await validate_or_deadletter(
        _Sample,
        b"not json {{{",
        channel=channel,
        source_queue="q.test",
    )
    assert obj is None
    dlq_exchange.publish.assert_awaited_once()


@pytest.mark.asyncio
async def test_validate_or_deadletter_dlqs_oversize() -> None:
    channel = AsyncMock()
    dlq_exchange = AsyncMock()
    channel.get_exchange.return_value = dlq_exchange

    body = b"x" * (MAX_MESSAGE_BYTES + 100)
    obj = await validate_or_deadletter(
        _Sample,
        body,
        channel=channel,
        source_queue="q.feature.cognitive",
    )
    assert obj is None
    dlq_exchange.publish.assert_awaited_once()
