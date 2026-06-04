# SPDX-License-Identifier: AGPL-3.0-only
"""ShieldWorker — consumes alerts, matches against user graphs, publishes push messages.

Flow per message:
1. Parse IncomingAlert from q.alert.push
2. Matcher: which users have this entity in their graph?
3. For each matched user:
   a. Check dedup: same (user_id, alert_type, entity_id) in last 15 min?
   b. Fetch user notification preferences from user_subscriptions
   c. Check severity threshold + category toggle
   d. Build ShieldPushMessage and publish to q.push.deliver
"""
from __future__ import annotations

import asyncio
import json
import signal
from typing import Optional

import aio_pika
import asyncpg
import redis.asyncio as aioredis
import structlog

from .config import (
    get_database_url,
    get_rabbitmq_url,
    get_redis_url,
    get_prefetch_count,
    get_dedup_window_seconds,
    get_db_pool_min,
    get_db_pool_max,
    CONSUME_QUEUE,
    PUBLISH_EXCHANGE,
)
from .dedup import ShieldDedup
from .matcher import MatchResult, ShieldMatcher
from .models import (
    ALERT_TYPE_MIN_SEVERITY,
    IncomingAlert,
    Severity,
    ShieldAlertType,
    ShieldPushMessage,
)

log = structlog.get_logger()

# ── SQL ──────────────────────────────────────────────────────────────────────

USER_SUBSCRIPTIONS_SQL = """
SELECT user_id, categories, severity_floor, channel
FROM user_subscriptions
WHERE user_id = ANY($1)
"""

# ── Message templates ────────────────────────────────────────────────────────

_TEMPLATES = {
    "shield_bot_follower": {
        "title": "Suspicious account in your network",
        "body": "An account you {relationship} was flagged as coordinated (score: {score:.2f})",
    },
    "shield_campaign_exposure": {
        "title": "Campaign exposure detected",
        "body": "{count} accounts you follow are part of a detected campaign",
    },
    "shield_suspicious_interaction": {
        "title": "Flagged interaction detected",
        "body": "An account you interacted with was flagged (score: {score:.2f})",
    },
    "shield_new_threat_follower": {
        "title": "Suspicious new follower",
        "body": "A suspicious account just followed you (score: {score:.2f})",
    },
    "shield_graph_scan_complete": {
        "title": "Graph scan complete",
        "body": "Your social graph scan has completed",
    },
}

_RELATIONSHIP_VERBS = {
    "follows": "follow",
    "followed_by": "are followed by",
    "interaction": "interacted with",
}


class ShieldWorker:
    """Main Shield worker — RabbitMQ consumer that matches alerts to user graphs."""

    def __init__(self) -> None:
        self._pool: Optional[asyncpg.Pool] = None
        self._connection: Optional[aio_pika.abc.AbstractRobustConnection] = None
        self._channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._publish_channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._publish_exchange: Optional[aio_pika.abc.AbstractExchange] = None
        self._redis: Optional[aioredis.Redis] = None
        self._shutdown_event = asyncio.Event()
        self._matcher: Optional[ShieldMatcher] = None
        self._dedup: Optional[ShieldDedup] = None

    def _init_components(self) -> None:
        """Initialize matcher and dedup after pool/redis are set."""
        self._matcher = ShieldMatcher(self._pool)
        self._dedup = ShieldDedup(self._redis, window_seconds=get_dedup_window_seconds())

    # ── Lifecycle ────────────────────────────────────────────────────────────

    async def start(self) -> None:
        structlog.configure(
            processors=[
                structlog.contextvars.merge_contextvars,
                structlog.processors.add_log_level,
                structlog.processors.TimeStamper(fmt="iso"),
                structlog.dev.ConsoleRenderer(),
            ],
            wrapper_class=structlog.make_filtering_bound_logger(0),
        )

        loop = asyncio.get_running_loop()
        for sig in (signal.SIGTERM, signal.SIGINT):
            loop.add_signal_handler(sig, self._shutdown_event.set)

        log.info("shield_worker_starting")

        self._pool = await asyncpg.create_pool(
            get_database_url(),
            min_size=get_db_pool_min(),
            max_size=get_db_pool_max(),
        )

        self._redis = aioredis.from_url(get_redis_url(), decode_responses=True)

        self._connection = await aio_pika.connect_robust(get_rabbitmq_url())

        # Consumer channel
        self._channel = await self._connection.channel()
        await self._channel.set_qos(prefetch_count=get_prefetch_count())
        # Self-declare for defence in depth — TopologyModule owns the
        # canonical declaration; this idempotent assert lets the worker
        # start cleanly even when topology recovery is in flight.
        queue = await self._channel.declare_queue(CONSUME_QUEUE, durable=True)
        await queue.consume(self._on_message)

        # Publisher channel
        self._publish_channel = await self._connection.channel()
        self._publish_exchange = await self._publish_channel.declare_exchange(
            PUBLISH_EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True,
        )

        self._init_components()

        # Start health check server
        from shared.health import start_health_server
        self._health_server, _health_task = start_health_server(
            "shield",
            amqp_check=lambda: self._connection is not None and not self._connection.is_closed,
            db_check=lambda: self._pool is not None and self._pool.get_size() > 0,
            extra_checks={"redis": lambda: self._redis is not None},
        )

        log.info("shield_worker_ready", consume_queue=CONSUME_QUEUE)
        await self._shutdown_event.wait()
        await self._shutdown()

    async def _shutdown(self) -> None:
        log.info("shield_worker_shutting_down")

        if hasattr(self, "_health_server") and self._health_server:
            await self._health_server.stop()

        if self._redis:
            await self._redis.aclose()
        if self._connection and not self._connection.is_closed:
            await self._connection.close()
        if self._pool:
            await self._pool.close()

        log.info("shield_worker_shutdown_complete")

    # ── Message handling ─────────────────────────────────────────────────────

    async def _on_message(self, message: aio_pika.IncomingMessage) -> None:
        try:
            alert = IncomingAlert.model_validate_json(message.body)
        except Exception:
            log.warning("shield.invalid_message", body=message.body[:200])
            await message.ack()
            return

        try:
            await self._process_alert(alert)
            await message.ack()
        except Exception:
            log.exception(
                "shield.processing_failed",
                alert_type=alert.alert_type,
                entity_id=alert.entity_id,
                redelivered=message.redelivered,
            )
            if message.redelivered:
                # Already retried once — send to DLQ
                await message.nack(requeue=False)
            else:
                # First failure — allow one requeue
                await message.nack(requeue=True)

    async def _process_alert(self, alert: IncomingAlert) -> None:
        """Core processing pipeline: match → dedup → preference check → publish."""
        matches = await self._matcher.match(alert)

        if not matches:
            log.debug("shield.no_matches", alert_type=alert.alert_type, entity_id=alert.entity_id)
            return

        # Batch-fetch user subscriptions for all matched users
        user_ids = list({m.user_id for m in matches})
        subscriptions = await self._fetch_subscriptions(user_ids)

        if not subscriptions:
            log.debug("shield.no_subscriptions", user_count=len(user_ids))
            return

        # Build a lookup: user_id -> list of subscription records
        sub_by_user: dict[str, list[dict]] = {}
        for sub in subscriptions:
            uid = sub["user_id"]
            if uid not in sub_by_user:
                sub_by_user[uid] = []
            sub_by_user[uid].append(sub)

        # Filter to matches that have subscriptions before dedup
        subscribed_matches = [m for m in matches if m.user_id in sub_by_user]
        if not subscribed_matches:
            return

        # Parallelize dedup checks across all subscribed matches
        dedup_results = await asyncio.gather(*[
            self._dedup.is_duplicate(
                user_id=match.user_id,
                alert_type=match.shield_alert_type,
                entity_id=alert.entity_id,
            )
            for match in subscribed_matches
        ])

        for match, is_dup in zip(subscribed_matches, dedup_results):
            if is_dup:
                continue

            # Check preferences for each subscription the user has
            user_subs = sub_by_user[match.user_id]
            channels = self._filter_channels(
                user_subs, match.shield_alert_type, alert.severity,
            )

            if not channels:
                continue

            # Build and publish personalized message
            push_msg = self._build_push_message(alert, match, channels)
            await self._publish(push_msg)

    # ── Subscription + preference checking ───────────────────────────────────

    async def _fetch_subscriptions(self, user_ids: list[str]) -> list[dict]:
        """Fetch notification preferences for a batch of users."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(USER_SUBSCRIPTIONS_SQL, user_ids)
        return [dict(r) for r in rows]

    def _filter_channels(
        self,
        subscriptions: list[dict],
        shield_alert_type: str,
        alert_severity: str,
    ) -> list[str]:
        """Determine which channels to deliver on based on user preferences.

        Returns a list of channel names (e.g. ['web_push', 'extension']).
        Returns empty list if the alert should be suppressed.
        """
        try:
            severity = Severity(alert_severity)
        except ValueError:
            severity = Severity.MEDIUM

        channels = []
        for sub in subscriptions:
            # Check category toggle
            categories = sub.get("categories") or {}
            if isinstance(categories, str):
                categories = json.loads(categories)

            cat_prefs = categories.get(shield_alert_type, {})
            if isinstance(cat_prefs, dict) and cat_prefs.get("enabled") is False:
                continue

            # Check category-level min severity
            cat_min = cat_prefs.get("min_severity") if isinstance(cat_prefs, dict) else None
            if cat_min:
                try:
                    if not severity.meets_threshold(Severity(cat_min)):
                        continue
                except ValueError:
                    pass

            # Check global severity floor
            floor_str = sub.get("severity_floor", "medium")
            try:
                floor = Severity(floor_str)
            except ValueError:
                floor = Severity.MEDIUM

            if not severity.meets_threshold(floor):
                continue

            channel = sub.get("channel", "web_push")
            if channel not in channels:
                channels.append(channel)

        return channels

    # ── Message building ─────────────────────────────────────────────────────

    def _build_push_message(
        self,
        alert: IncomingAlert,
        match: MatchResult,
        channels: list[str],
    ) -> ShieldPushMessage:
        """Build a personalized ShieldPushMessage for a matched user."""
        template = _TEMPLATES.get(match.shield_alert_type, _TEMPLATES["shield_bot_follower"])

        # Compute the highest score from the alert for display
        top_score = max(alert.scores.values()) if alert.scores else 0.0

        # Use alert-provided title/body when available, otherwise generate from template
        title = alert.title or template["title"]

        # Format body based on alert type
        if alert.body:
            body = alert.body
        elif match.shield_alert_type == "shield_campaign_exposure":
            body = template["body"].format(count=match.campaign_member_count)
        else:
            relationship_verb = _RELATIONSHIP_VERBS.get(match.relationship, "follow")
            body = template["body"].format(
                relationship=relationship_verb,
                score=top_score,
            )

        # Build metadata
        metadata: dict = {
            "scores": alert.scores,
            "relationship": match.relationship,
            "campaign_id": alert.campaign.get("campaign_id") if alert.campaign else None,
        }
        if match.campaign_member_count > 0:
            metadata["campaign_member_count"] = match.campaign_member_count
            metadata["matched_entity_ids"] = match.matched_entity_ids

        return ShieldPushMessage(
            user_id=match.user_id,
            alert_type=match.shield_alert_type,
            severity=alert.severity,
            title=title,
            body=body,
            entity_id=alert.entity_id,
            entity_type=alert.entity_type,
            action_url=f"/accounts?id={alert.entity_id}",
            channels=channels,
            metadata=metadata,
        )

    # ── Publishing ───────────────────────────────────────────────────────────

    async def _publish(self, msg: ShieldPushMessage) -> None:
        """Publish a ShieldPushMessage to q.push.deliver."""
        await self._publish_exchange.publish(
            aio_pika.Message(
                body=msg.model_dump_json().encode(),
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            ),
            routing_key="",
        )
        log.info(
            "shield.published",
            user_id=msg.user_id,
            alert_type=msg.alert_type,
            severity=msg.severity,
            channels=msg.channels,
        )
