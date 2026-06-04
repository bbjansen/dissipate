# SPDX-License-Identifier: AGPL-3.0-only
"""Base worker class for Python feature workers.

Provides the aio-pika consumer loop, asyncpg pool management,
graceful shutdown, and FeatureCompletedEvent publishing.
"""
from __future__ import annotations

import asyncio
import signal
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Optional

import aio_pika
import asyncpg
import structlog

from shared.config import get_database_url, get_rabbitmq_url
from shared.db import create_pool
from shared.events import AnalysisReadyMessage, FeatureCompletedEvent
from shared.health import HealthServer, start_health_server
from shared.signing import (
    ReplayCache,
    ReplayedMessageError,
    SigningConfig,
    SigningError,
    sign_payload,
    verify_headers,
)
from shared.validation import body_fingerprint, validate_or_deadletter

logger = structlog.get_logger()


class BaseWorker(ABC):
    """Skeleton for all Python analysis workers.

    Subclasses implement ``worker_name``, ``queue_name``,
    ``prefetch_count``, ``stage_name``, and ``process``.
    """

    # ── abstract properties / methods ─────────────────────────────────────
    @property
    @abstractmethod
    def worker_name(self) -> str:
        """Short identifier used in events and logs (e.g. 'clip')."""

    @property
    @abstractmethod
    def queue_name(self) -> str:
        """RabbitMQ queue to consume from (e.g. 'q.feature.clip')."""

    @property
    @abstractmethod
    def prefetch_count(self) -> int:
        """QoS prefetch — controls concurrency."""

    @property
    @abstractmethod
    def stage_name(self) -> str:
        """Stage tag checked in analysis_stages (e.g. 'clip')."""

    @abstractmethod
    async def process(
        self,
        msg: AnalysisReadyMessage,
        pool: asyncpg.Pool,
    ) -> bool:
        """Process a single message.  Return True on success, False on failure."""

    # ── lifecycle ──────────────────────────────────────────────────────────
    def __init__(self) -> None:
        self._pool: Optional[asyncpg.Pool] = None
        self._connection: Optional[aio_pika.abc.AbstractRobustConnection] = None
        self._channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._complete_exchange: Optional[aio_pika.abc.AbstractExchange] = None
        self._shutdown_event = asyncio.Event()
        self._health_server: Optional[HealthServer] = None
        self._health_task: Optional[asyncio.Task] = None
        self._signing_config: SigningConfig = SigningConfig.from_env()
        self._replay_cache: Optional[ReplayCache] = None

    def _check_amqp(self) -> bool:
        return self._connection is not None and not self._connection.is_closed

    def _check_db(self) -> bool:
        return self._pool is not None and self._pool.get_size() > 0

    async def start(self) -> None:
        log = logger.bind(worker=self.worker_name)
        log.info("worker.starting")

        self._pool = await create_pool(get_database_url())

        self._connection = await aio_pika.connect_robust(
            get_rabbitmq_url(self.worker_name),
        )
        self._channel = await self._connection.channel()
        await self._channel.set_qos(prefetch_count=self.prefetch_count)

        # Declare exchange for publishing completion events
        self._complete_exchange = await self._channel.declare_exchange(
            "analysis.complete",
            aio_pika.ExchangeType.TOPIC,
            durable=True,
        )

        # Passive declare: queue topology (quorum type, TTL, DLX routing) is
        # owned by infra/rmq/setup-topology.ts which runs as a one-shot init
        # container before any consumer starts. We just verify the queue
        # exists — passing `durable=True` without `passive=True` would create
        # a classic queue with no DLX/TTL and conflict with the canonical
        # quorum declaration.
        queue = await self._channel.declare_queue(
            self.queue_name, passive=True,
        )
        await queue.consume(self._on_message)

        # Start health check server
        self._health_server, self._health_task = start_health_server(
            self.worker_name,
            amqp_check=self._check_amqp,
            db_check=self._check_db,
        )

        # Hook for subclasses to declare exchanges after the channel is ready
        await self._post_connect()

        log.info("worker.ready", queue=self.queue_name)

        # Block until shutdown signal
        await self._shutdown_event.wait()

        log.info("worker.stopping")
        if self._health_task and not self._health_task.done():
            self._health_task.cancel()
        if self._health_server:
            await self._health_server.stop()
        if self._channel and not self._channel.is_closed:
            await self._channel.close()
        if self._connection and not self._connection.is_closed:
            await self._connection.close()
        if self._pool:
            await self._pool.close()
        log.info("worker.stopped")

    async def _post_connect(self) -> None:
        """Hook for subclasses to perform setup after the channel is ready.

        Override this to eagerly declare exchanges or perform other
        initialization that requires the AMQP channel.
        """

    def enable_replay_protection(self, redis_client) -> None:
        """Opt-in: enable nonce tracking via the supplied Redis client.

        Workers with Redis already wired (shield, cognitive) call this
        after connecting.  When unset, signing still happens but replay
        attacks within the timestamp skew window are not detected.
        """
        self._replay_cache = ReplayCache(
            redis_client,
            ttl_seconds=self._signing_config.max_skew_seconds,
        )

    # ── message handling ──────────────────────────────────────────────────
    async def _on_message(self, message: aio_pika.IncomingMessage) -> None:
        log = logger.bind(worker=self.worker_name)

        # Step 1 — verify HMAC signature.  Reject (dead-letter) before
        # any further processing so forged messages never reach the
        # business logic or LLM client.
        try:
            timestamp, nonce = verify_headers(
                self._signing_config,
                message.body,
                dict(message.headers or {}),
            )
            # Step 1b — replay protection (opt-in via enable_replay_protection).
            if self._replay_cache is not None and nonce:
                fresh = await self._replay_cache.check_and_record(nonce)
                if not fresh:
                    raise ReplayedMessageError(f"nonce {nonce[:8]}… already seen")
        except SigningError as exc:
            log.warning(
                "message.signature_rejected",
                error=type(exc).__name__,
                detail=str(exc),
                body_hash=body_fingerprint(message.body),
            )
            if self._channel is not None:
                try:
                    from shared.validation import publish_dead_letter
                    await publish_dead_letter(
                        self._channel,
                        source_queue=self.queue_name,
                        body=message.body,
                        reason=f"signing:{type(exc).__name__}",
                    )
                except Exception:
                    log.exception("dlq.publish_failed")
            await message.ack()
            return

        # Step 2 — schema-validate with Pydantic + auto-DLQ on failure.
        assert self._channel is not None
        msg = await validate_or_deadletter(
            AnalysisReadyMessage,
            message.body,
            channel=self._channel,
            source_queue=self.queue_name,
        )
        if msg is None:
            await message.ack()
            return

        log = log.bind(observation_id=msg.observation_id, platform=msg.platform)

        # Step 3 — stage gate.  Don't waste a process() call when the
        # message wasn't fanned out to us for analysis.
        if self.stage_name not in msg.analysis_stages:
            log.debug("stage.skipped", stage=self.stage_name)
            await message.ack()
            return

        # Step 4 — business logic.  Wrap in try/except so a failure in
        # process() still acks the message (the consumer contract for
        # this base class is at-most-once; non-idempotent workers must
        # override _on_message).
        success = False
        error_message: Optional[str] = None
        try:
            assert self._pool is not None
            success = await self.process(msg, self._pool)
        except Exception as exc:
            error_message = str(exc)
            log.exception("process.failed", error=error_message)

        await self._publish_completed(msg, success, error_message)
        await message.ack()

    async def _publish_completed(
        self,
        msg: AnalysisReadyMessage,
        success: bool,
        error_message: Optional[str],
    ) -> None:
        assert self._complete_exchange is not None
        event = FeatureCompletedEvent(
            observation_id=msg.observation_id,
            worker=self.worker_name,
            platform=msg.platform,
            completed_at=datetime.now(timezone.utc),
            success=success,
            error_message=error_message,
        )
        routing_key = f"{msg.platform}.{self.worker_name}_done"
        body = event.model_dump_json().encode()
        signing_headers = sign_payload(self._signing_config, body)
        await self._complete_exchange.publish(
            aio_pika.Message(
                body=body,
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                headers=signing_headers or None,
            ),
            routing_key=routing_key,
        )
        logger.debug(
            "event.published",
            routing_key=routing_key,
            success=success,
            worker=self.worker_name,
        )

    # ── signal handling ───────────────────────────────────────────────────
    def _handle_signal(self) -> None:
        logger.info("signal.received", worker=self.worker_name)
        self._shutdown_event.set()

    def run(self) -> None:
        """Entry point — sets up signal handlers and runs the event loop."""
        loop = asyncio.new_event_loop()
        for sig in (signal.SIGTERM, signal.SIGINT):
            loop.add_signal_handler(sig, self._handle_signal)
        try:
            loop.run_until_complete(self.start())
        finally:
            loop.close()
