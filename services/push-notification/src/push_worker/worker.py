"""Push notification worker — consumes messages from RabbitMQ and delivers notifications."""
from __future__ import annotations

import asyncio
import json

import aio_pika
import aio_pika.abc
import asyncpg
import structlog

from push_worker.config import Config
from push_worker.db import PushDB
from push_worker.extension_relay import ExtensionRelay
from push_worker.models import PushMessage, Severity, WebPushSubscription
from push_worker.web_push import WebPushDelivery

log = structlog.get_logger()

SEVERITY_RANK: dict[Severity, int] = {
    Severity.low: 0,
    Severity.medium: 1,
    Severity.high: 2,
    Severity.critical: 3,
}


class PushWorker:
    """Orchestrates push delivery across web-push and extension channels."""

    def __init__(
        self,
        config: Config,
        pool: asyncpg.Pool,
        channel: aio_pika.abc.AbstractChannel,
    ) -> None:
        self._config = config
        self._db = PushDB(pool)
        self._web_push = WebPushDelivery(config)
        self._extension_relay = ExtensionRelay(channel)

    async def handle_message(self, raw: aio_pika.abc.AbstractIncomingMessage) -> None:
        """Process a single incoming push message from the queue."""
        async with raw.process():
            try:
                msg = PushMessage.model_validate_json(raw.body)
            except Exception as exc:
                log.warning("invalid_push_message", error=str(exc))
                return

            log.info(
                "push_message_received",
                user_id=msg.user_id,
                alert_type=msg.alert_type,
                severity=msg.severity.value,
            )

            subs = await self._db.get_subscriptions_for_user(msg.user_id)
            if not subs:
                log.debug("no_subscriptions", user_id=msg.user_id)
                return

            delivery_logs: list[dict] = []

            for sub in subs:
                sub_channel = sub["channel"]
                if sub_channel not in msg.channels:
                    continue

                # Severity gate
                floor = Severity(sub.get("severity_floor", "medium"))
                if SEVERITY_RANK[msg.severity] < SEVERITY_RANK[floor]:
                    continue

                # Category gate
                categories = sub.get("categories") or {}
                if categories:
                    cat_config = categories.get(msg.alert_type)
                    if cat_config and not cat_config.get("enabled", True):
                        continue

                try:
                    if sub_channel == "web_push":
                        ws = WebPushSubscription(
                            endpoint=sub["endpoint"],
                            p256dh=sub["p256dh"],
                            auth=sub["auth"],
                            user_id=msg.user_id,
                        )
                        delivered = await self._web_push.deliver(ws, msg)
                        if not delivered:
                            await self._db.remove_subscription(sub["endpoint"])
                            delivery_logs.append({
                                "user_id": msg.user_id, "alert_type": msg.alert_type,
                                "entity_id": msg.entity_id, "severity": msg.severity.value,
                                "channel": "web_push", "status": "failed",
                            })
                        else:
                            delivery_logs.append({
                                "user_id": msg.user_id, "alert_type": msg.alert_type,
                                "entity_id": msg.entity_id, "severity": msg.severity.value,
                                "channel": "web_push", "status": "delivered",
                            })
                    elif sub_channel == "extension":
                        await self._extension_relay.relay(msg)
                        delivery_logs.append({
                            "user_id": msg.user_id, "alert_type": msg.alert_type,
                            "entity_id": msg.entity_id, "severity": msg.severity.value,
                            "channel": "extension", "status": "delivered",
                        })
                except Exception as exc:
                    log.warning(
                        "push_delivery_failed",
                        user_id=msg.user_id,
                        channel=sub_channel,
                        error=str(exc),
                    )
                    delivery_logs.append({
                        "user_id": msg.user_id, "alert_type": msg.alert_type,
                        "entity_id": msg.entity_id, "severity": msg.severity.value,
                        "channel": sub_channel, "status": "failed",
                    })

            if delivery_logs:
                await self._db.log_deliveries_batch(delivery_logs)


async def main() -> None:
    """Worker entry point — connect to RabbitMQ and consume the push queue forever."""
    import signal

    config = Config()
    log.info("push_worker_starting", queue=config.QUEUE_NAME)

    pool = await asyncpg.create_pool(config.DATABASE_URL, min_size=2, max_size=5)
    connection = await aio_pika.connect_robust(config.AMQP_URL)
    channel = await connection.channel()
    await channel.set_qos(prefetch_count=config.PREFETCH_COUNT)

    worker = PushWorker(config, pool, channel)
    # Self-declare for defence in depth — the analysis-pipeline TopologyModule
    # is the single source of truth, but workers idempotently re-assert their
    # consumer queue so they start cleanly during topology recovery.
    queue = await channel.declare_queue(config.QUEUE_NAME, durable=True)
    await queue.consume(worker.handle_message)

    # Start health check server
    from shared.health import start_health_server
    health_server, health_task = start_health_server(
        "push_notification",
        amqp_check=lambda: connection is not None and not connection.is_closed,
        db_check=lambda: pool is not None and pool.get_size() > 0,
    )

    shutdown_event = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, shutdown_event.set)

    log.info("push_worker_ready")
    await shutdown_event.wait()

    log.info("push_worker_shutting_down")
    if health_task and not health_task.done():
        health_task.cancel()
    await health_server.stop()
    if channel and not channel.is_closed:
        await channel.close()
    await connection.close()
    await pool.close()
    log.info("push_worker_shutdown_complete")
