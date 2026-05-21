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

    def _check_amqp(self) -> bool:
        return self._connection is not None and not self._connection.is_closed

    def _check_db(self) -> bool:
        return self._pool is not None and self._pool.get_size() > 0

    async def start(self) -> None:
        log = logger.bind(worker=self.worker_name)
        log.info("worker.starting")

        self._pool = await create_pool(get_database_url())

        self._connection = await aio_pika.connect_robust(get_rabbitmq_url())
        self._channel = await self._connection.channel()
        await self._channel.set_qos(prefetch_count=self.prefetch_count)

        # Declare exchange for publishing completion events
        self._complete_exchange = await self._channel.declare_exchange(
            "analysis.complete",
            aio_pika.ExchangeType.TOPIC,
            durable=True,
        )

        queue = await self._channel.declare_queue(
            self.queue_name, durable=True, passive=True,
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

    # ── message handling ──────────────────────────────────────────────────
    async def _on_message(self, message: aio_pika.IncomingMessage) -> None:
        log = logger.bind(worker=self.worker_name)
        async with message.process(requeue=not message.redelivered):
            try:
                msg = AnalysisReadyMessage.model_validate_json(message.body)
            except Exception:
                log.warning("message.parse_failed", body=message.body[:200])
                return

            log = log.bind(observation_id=msg.observation_id, platform=msg.platform)

            # Gate: only process if our stage is requested
            if self.stage_name not in msg.analysis_stages:
                log.debug("stage.skipped", stage=self.stage_name)
                return

            success = False
            error_message: Optional[str] = None
            try:
                assert self._pool is not None
                success = await self.process(msg, self._pool)
            except Exception as exc:
                error_message = str(exc)
                log.exception("process.failed", error=error_message)

            await self._publish_completed(msg, success, error_message)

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
        await self._complete_exchange.publish(
            aio_pika.Message(
                body=event.model_dump_json().encode(),
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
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
