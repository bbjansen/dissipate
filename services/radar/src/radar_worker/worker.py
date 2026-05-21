# SPDX-License-Identifier: AGPL-3.0-only
"""RadarWorker — situational awareness via watchlist-matched alerts and periodic polling.

Two input paths:
1. Event-driven: consumes alerts from q.radar.evaluate, matches against watchlists.
2. Periodic: polls observation volume and sentiment data, detects spikes.

Both paths dedup via Redis (30-min window) and publish to q.push.deliver.
"""
from __future__ import annotations

import asyncio
import json
import signal
from typing import Any, Optional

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
    get_poll_interval_seconds,
    get_volume_window_minutes,
    get_sentiment_delta_threshold,
    get_db_pool_min,
    get_db_pool_max,
    CONSUME_QUEUE,
    PUBLISH_EXCHANGE,
    ALERTS_EXCHANGE,
)
from .dedup import RadarDedup
from .matcher import RadarMatcher
from .models import (
    IncomingAlert,
    RadarPushMessage,
    Severity,
    WatchlistItem,
)
from .volume_detector import detect_volume_spike
from .sentiment_detector import detect_sentiment_shift

log = structlog.get_logger()

# ── SQL ──────────────────────────────────────────────────────────────────────

USER_SUBSCRIPTIONS_SQL = """
SELECT user_id, categories, severity_floor, channel
FROM user_subscriptions
WHERE user_id = ANY($1)
"""

# Helper: maps the cc_sentiment enum to a float for averaging.
_SENTIMENT_SCORE_EXPR = """
CASE cc_sentiment
  WHEN 'positive' THEN  1.0
  WHEN 'negative' THEN -1.0
  WHEN 'neutral'  THEN  0.0
  WHEN 'mixed'    THEN  0.0
END
""".strip()

# Volume: batched current counts for multiple keywords
VOLUME_CURRENT_BATCH_SQL = """
SELECT kw, COUNT(*) AS cnt
FROM UNNEST($2::text[]) AS kw
JOIN observations ON (
    observed_at > NOW() - make_interval(mins => $1)
    AND (
      (hashtags @> ARRAY[kw]::text[])
      OR (text_excerpt ILIKE '%' || kw || '%')
    )
    AND deleted_at IS NULL
)
GROUP BY kw
"""

# Volume: batched baseline buckets for multiple keywords
VOLUME_BASELINE_BATCH_SQL = """
SELECT kw, COUNT(*) AS cnt,
       DATE_TRUNC('minute', observed_at)
         - ((EXTRACT(MINUTE FROM observed_at)::int % 5) * INTERVAL '1 minute') AS bucket
FROM UNNEST($2::text[]) AS kw
JOIN observations ON (
    observed_at > NOW() - INTERVAL '24 hours'
    AND observed_at <= NOW() - make_interval(mins => $1)
    AND (
      (hashtags @> ARRAY[kw]::text[])
      OR (text_excerpt ILIKE '%' || kw || '%')
    )
    AND deleted_at IS NULL
)
GROUP BY kw, bucket
ORDER BY kw, bucket
"""

# Sentiment: batched current averages for multiple keywords
SENTIMENT_CURRENT_BATCH_SQL = f"""
SELECT kw, AVG({_SENTIMENT_SCORE_EXPR}) AS avg_sentiment
FROM UNNEST($2::text[]) AS kw
JOIN observations ON (
    observed_at > NOW() - make_interval(mins => $1)
    AND (
      (hashtags @> ARRAY[kw]::text[])
      OR (text_excerpt ILIKE '%' || kw || '%')
    )
    AND cc_sentiment IS NOT NULL
    AND cc_sentiment != 'unknown'
    AND deleted_at IS NULL
)
GROUP BY kw
"""

# Sentiment: batched baseline averages for multiple keywords
SENTIMENT_BASELINE_BATCH_SQL = f"""
SELECT kw, AVG({_SENTIMENT_SCORE_EXPR}) AS avg_sentiment
FROM UNNEST($2::text[]) AS kw
JOIN observations ON (
    observed_at > NOW() - INTERVAL '24 hours'
    AND observed_at <= NOW() - make_interval(mins => $1)
    AND (
      (hashtags @> ARRAY[kw]::text[])
      OR (text_excerpt ILIKE '%' || kw || '%')
    )
    AND cc_sentiment IS NOT NULL
    AND cc_sentiment != 'unknown'
    AND deleted_at IS NULL
)
GROUP BY kw
"""

# Audit log insert
INSERT_RADAR_EVENT_SQL = """
INSERT INTO radar_events (user_id, watchlist_item_id, alert_type, severity, title, body, detection_data, channel)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
"""


class RadarWorker:
    """Main Radar worker — event-driven alert matching + periodic volume/sentiment polling."""

    def __init__(self) -> None:
        self._pool: Optional[asyncpg.Pool] = None
        self._connection: Optional[aio_pika.abc.AbstractRobustConnection] = None
        self._channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._publish_channel: Optional[aio_pika.abc.AbstractChannel] = None
        self._publish_exchange: Optional[aio_pika.abc.AbstractExchange] = None
        self._redis: Optional[aioredis.Redis] = None
        self._shutdown_event = asyncio.Event()
        self._matcher: Optional[RadarMatcher] = None
        self._dedup: Optional[RadarDedup] = None

    def _init_components(self) -> None:
        """Initialize matcher and dedup after pool/redis are set."""
        self._matcher = RadarMatcher(self._pool)
        self._dedup = RadarDedup(self._redis, window_seconds=get_dedup_window_seconds())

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

        log.info("radar_worker_starting")

        self._pool = await asyncpg.create_pool(
            get_database_url(),
            min_size=get_db_pool_min(),
            max_size=get_db_pool_max(),
        )

        self._redis = aioredis.from_url(get_redis_url(), decode_responses=True)

        self._connection = await aio_pika.connect_robust(get_rabbitmq_url())

        # Consumer channel — declare queue and bind to alerts exchange
        self._channel = await self._connection.channel()
        await self._channel.set_qos(prefetch_count=get_prefetch_count())

        alerts_exchange = await self._channel.declare_exchange(
            ALERTS_EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True,
        )
        queue = await self._channel.declare_queue(CONSUME_QUEUE, durable=True)
        await queue.bind(alerts_exchange, routing_key="alert.#")
        await queue.consume(self._on_message)

        # Publisher channel
        self._publish_channel = await self._connection.channel()
        self._publish_exchange = await self._publish_channel.declare_exchange(
            PUBLISH_EXCHANGE, aio_pika.ExchangeType.FANOUT, durable=True,
        )

        self._init_components()

        # Start health check server
        from shared.health import start_health_server
        self._health_server, _health_task = start_health_server(
            "radar",
            amqp_check=lambda: self._connection is not None and not self._connection.is_closed,
            db_check=lambda: self._pool is not None and self._pool.get_size() > 0,
            extra_checks={"redis": lambda: self._redis is not None},
        )

        log.info("radar_worker_ready", consume_queue=CONSUME_QUEUE)

        # Start periodic polling loop
        poll_task = asyncio.create_task(self._poll_loop())

        await self._shutdown_event.wait()

        poll_task.cancel()
        await self._shutdown()

    async def _shutdown(self) -> None:
        log.info("radar_worker_shutting_down")

        if hasattr(self, "_health_server") and self._health_server:
            await self._health_server.stop()

        if self._redis:
            await self._redis.aclose()
        if self._publish_channel and not self._publish_channel.is_closed:
            await self._publish_channel.close()
        if self._channel and not self._channel.is_closed:
            await self._channel.close()
        if self._connection and not self._connection.is_closed:
            await self._connection.close()
        if self._pool:
            await self._pool.close()

        log.info("radar_worker_shutdown_complete")

    # ── Event-driven message handling ────────────────────────────────────────

    async def _on_message(self, message: aio_pika.IncomingMessage) -> None:
        try:
            alert = IncomingAlert.model_validate_json(message.body)
        except Exception:
            log.warning("radar.invalid_message", body=message.body[:200])
            await message.ack()
            return

        try:
            await self._process_alert(alert)
            await message.ack()
        except Exception:
            log.exception(
                "radar.processing_failed",
                alert_type=alert.alert_type,
                entity_id=alert.entity_id,
                redelivered=message.redelivered,
            )
            if message.redelivered:
                await message.nack(requeue=False)
            else:
                await message.nack(requeue=True)

    async def _process_alert(self, alert: IncomingAlert) -> None:
        """Core event-driven processing: match alert against watchlists -> dedup -> publish."""
        matches = await self._matcher.match_alert(alert)

        if not matches:
            log.debug("radar.no_matches", alert_type=alert.alert_type, entity_id=alert.entity_id)
            return

        # Batch-fetch user subscriptions
        user_ids = list({m["watchlist_item"].user_id for m in matches})
        subscriptions = await self._fetch_subscriptions(user_ids)
        sub_by_user: dict[str, list[dict]] = {}
        for sub in subscriptions:
            uid = sub["user_id"]
            if uid not in sub_by_user:
                sub_by_user[uid] = []
            sub_by_user[uid].append(sub)

        for match in matches:
            item: WatchlistItem = match["watchlist_item"]
            radar_alert_type: str = match["radar_alert_type"]

            # Dedup check
            is_dup = await self._dedup.is_duplicate(
                user_id=item.user_id,
                alert_type=radar_alert_type,
                item_id=item.id,
            )
            if is_dup:
                continue

            # Determine channels from user subscriptions
            channels = self._filter_channels(
                sub_by_user.get(item.user_id, []),
                radar_alert_type,
                alert.severity,
            )

            if not channels:
                channels = ["web_push"]  # Default fallback

            push_msg = self._build_alert_push_message(alert, item, radar_alert_type, channels)
            await self._publish(push_msg)
            await self._log_radar_event(push_msg, item, channels[0] if channels else None)

    # ── Periodic polling ─────────────────────────────────────────────────────

    async def _poll_loop(self) -> None:
        """Periodically poll for volume spikes and sentiment shifts."""
        interval = get_poll_interval_seconds()
        while not self._shutdown_event.is_set():
            try:
                await self._poll_volume_spikes()
                await self._poll_sentiment_shifts()
            except Exception:
                log.exception("radar.poll_cycle_failed")

            try:
                await asyncio.wait_for(self._shutdown_event.wait(), timeout=interval)
                break
            except asyncio.TimeoutError:
                pass

    async def _poll_volume_spikes(self) -> None:
        """Check all active hashtag/keyword watchlist items for volume spikes (batched)."""
        window_min = get_volume_window_minutes()

        for item_type in ("hashtag", "keyword"):
            items = await self._matcher.get_active_items(item_type)
            if not items:
                continue

            # Build keyword list and index by search value
            items_by_kw: dict[str, list[WatchlistItem]] = {}
            for item in items:
                kw = item.item_value.lstrip("#") if item.item_type == "hashtag" else item.item_value
                items_by_kw.setdefault(kw, []).append(item)

            keywords = list(items_by_kw.keys())

            # Batch queries: one for current counts, one for baseline buckets
            async with self._pool.acquire() as conn:
                current_rows = await conn.fetch(VOLUME_CURRENT_BATCH_SQL, window_min, keywords)
                baseline_rows = await conn.fetch(VOLUME_BASELINE_BATCH_SQL, window_min, keywords)

            current_by_kw: dict[str, int] = {r["kw"]: int(r["cnt"]) for r in current_rows}
            baseline_by_kw: dict[str, list[float]] = {}
            for r in baseline_rows:
                baseline_by_kw.setdefault(r["kw"], []).append(float(r["cnt"]))

            # Evaluate each item against the batched results
            for kw, kw_items in items_by_kw.items():
                current_count = current_by_kw.get(kw, 0)
                baseline = baseline_by_kw.get(kw, [])

                if not baseline or current_count == 0:
                    continue

                for item in kw_items:
                    try:
                        await self._evaluate_volume_spike(item, window_min, current_count, baseline)
                    except Exception:
                        log.exception("radar.volume_check_failed", item_id=item.id, item_value=item.item_value)

    async def _evaluate_volume_spike(
        self, item: WatchlistItem, window_min: int, current_count: int, baseline: list[float],
    ) -> None:
        """Evaluate a single watchlist item for a volume spike using pre-fetched data."""
        spike = detect_volume_spike(
            current_count=current_count,
            baseline_samples=baseline,
            sigma_threshold=item.volume_threshold,
        )

        if spike is None:
            return

        # Dedup
        is_dup = await self._dedup.is_duplicate(
            user_id=item.user_id,
            alert_type="radar_volume_spike",
            item_id=item.id,
        )
        if is_dup:
            return

        severity = "high" if spike["z_score"] >= 5.0 else "medium"
        push_msg = RadarPushMessage(
            user_id=item.user_id,
            alert_type="radar_volume_spike",
            severity=severity,
            title=f"Volume spike — {item.item_value}",
            body=(
                f"{item.item_value} surged to {spike['current_count']} posts/{window_min}min "
                f"(baseline: {spike['baseline_mean']:.0f}). Z-score: {spike['z_score']:.1f}."
            ),
            entity_id=item.id,
            entity_type="watchlist_item",
            action_url=f"/radar?item={item.id}",
            channels=["web_push", "extension"],
            metadata={
                "watchlist_id": item.id,
                "item_value": item.item_value,
                "item_type": item.item_type,
                **spike,
            },
        )

        # Fetch subscriptions for this user to determine channels
        subs = await self._fetch_subscriptions([item.user_id])
        if subs:
            channels = self._filter_channels(subs, "radar_volume_spike", severity)
            if channels:
                push_msg.channels = channels

        await self._publish(push_msg)
        await self._log_radar_event(push_msg, item, push_msg.channels[0] if push_msg.channels else None)

    async def _poll_sentiment_shifts(self) -> None:
        """Check all active watchlist items with track_sentiment=True for sentiment shifts (batched)."""
        window_min = get_volume_window_minutes()
        delta_threshold = get_sentiment_delta_threshold()

        for item_type in ("hashtag", "keyword"):
            items = await self._matcher.get_active_items(item_type)
            if not items:
                continue

            # Filter to sentiment-tracked items and build keyword index
            items_by_kw: dict[str, list[WatchlistItem]] = {}
            for item in items:
                if not item.track_sentiment:
                    continue
                kw = item.item_value.lstrip("#") if item.item_type == "hashtag" else item.item_value
                items_by_kw.setdefault(kw, []).append(item)

            if not items_by_kw:
                continue

            keywords = list(items_by_kw.keys())

            # Batch queries: one for current sentiment, one for baseline
            async with self._pool.acquire() as conn:
                current_rows = await conn.fetch(SENTIMENT_CURRENT_BATCH_SQL, window_min, keywords)
                baseline_rows = await conn.fetch(SENTIMENT_BASELINE_BATCH_SQL, window_min, keywords)

            current_by_kw: dict[str, float] = {
                r["kw"]: float(r["avg_sentiment"]) for r in current_rows if r["avg_sentiment"] is not None
            }
            baseline_by_kw: dict[str, float] = {
                r["kw"]: float(r["avg_sentiment"]) for r in baseline_rows if r["avg_sentiment"] is not None
            }

            # Evaluate each item against the batched results
            for kw, kw_items in items_by_kw.items():
                current_sentiment = current_by_kw.get(kw)
                baseline_sentiment = baseline_by_kw.get(kw)

                for item in kw_items:
                    try:
                        await self._evaluate_sentiment_shift(
                            item, current_sentiment, baseline_sentiment, delta_threshold,
                        )
                    except Exception:
                        log.exception("radar.sentiment_check_failed", item_id=item.id, item_value=item.item_value)

    async def _evaluate_sentiment_shift(
        self,
        item: WatchlistItem,
        current_sentiment: float | None,
        baseline_sentiment: float | None,
        delta_threshold: float,
    ) -> None:
        """Evaluate a single watchlist item for a sentiment shift using pre-fetched data."""
        shift = detect_sentiment_shift(
            current_sentiment=current_sentiment,
            baseline_sentiment=baseline_sentiment,
            delta_threshold=delta_threshold,
        )

        if shift is None:
            return

        # Dedup
        is_dup = await self._dedup.is_duplicate(
            user_id=item.user_id,
            alert_type="radar_sentiment_shift",
            item_id=item.id,
        )
        if is_dup:
            return

        severity = "high" if abs(shift["delta"]) >= 0.5 else "medium"
        direction_label = "improved" if shift["direction"] == "positive" else "deteriorated"
        push_msg = RadarPushMessage(
            user_id=item.user_id,
            alert_type="radar_sentiment_shift",
            severity=severity,
            title=f"Sentiment shift — {item.item_value}",
            body=(
                f"Sentiment on {item.item_value} {direction_label}: "
                f"{shift['current_sentiment']:.2f} (was {shift['baseline_sentiment']:.2f}). "
                f"Delta: {shift['delta']:+.2f}."
            ),
            entity_id=item.id,
            entity_type="watchlist_item",
            action_url=f"/radar?item={item.id}",
            channels=["web_push", "extension"],
            metadata={
                "watchlist_id": item.id,
                "item_value": item.item_value,
                "item_type": item.item_type,
                **shift,
            },
        )

        await self._publish(push_msg)
        await self._log_radar_event(push_msg, item, push_msg.channels[0] if push_msg.channels else None)

    # ── Subscription + preference checking ───────────────────────────────────

    async def _fetch_subscriptions(self, user_ids: list[str]) -> list[dict]:
        """Fetch notification preferences for a batch of users."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(USER_SUBSCRIPTIONS_SQL, user_ids)
        return [dict(r) for r in rows]

    def _filter_channels(
        self,
        subscriptions: list[dict],
        radar_alert_type: str,
        alert_severity: str,
    ) -> list[str]:
        """Determine which channels to deliver on based on user preferences."""
        try:
            severity = Severity(alert_severity)
        except ValueError:
            severity = Severity.MEDIUM

        channels = []
        for sub in subscriptions:
            categories = sub.get("categories") or {}
            if isinstance(categories, str):
                categories = json.loads(categories)

            cat_prefs = categories.get(radar_alert_type, {})
            if isinstance(cat_prefs, dict) and cat_prefs.get("enabled") is False:
                continue

            cat_min = cat_prefs.get("min_severity") if isinstance(cat_prefs, dict) else None
            if cat_min:
                try:
                    if not severity.meets_threshold(Severity(cat_min)):
                        continue
                except ValueError:
                    pass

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

    def _build_alert_push_message(
        self,
        alert: IncomingAlert,
        item: WatchlistItem,
        radar_alert_type: str,
        channels: list[str],
    ) -> RadarPushMessage:
        """Build a RadarPushMessage from an event-driven alert match."""
        top_score = max(alert.scores.values()) if alert.scores else 0.0

        if radar_alert_type == "radar_coordination_spike":
            title = f"Coordination spike — {item.label or item.item_value}"
            body = f"A campaign involving a watched account was detected (confidence: {top_score:.2f})"
        else:
            title = f"Watched account flagged — {item.label or item.item_value}"
            body = f"Account {item.item_value} was flagged (score: {top_score:.2f})"

        return RadarPushMessage(
            user_id=item.user_id,
            alert_type=radar_alert_type,
            severity=alert.severity,
            title=title,
            body=body,
            entity_id=item.id,
            entity_type="watchlist_item",
            action_url=f"/radar?item={item.id}",
            channels=channels,
            metadata={
                "watchlist_id": item.id,
                "item_value": item.item_value,
                "item_type": item.item_type,
                "scores": alert.scores,
                "campaign_id": alert.campaign.get("campaign_id") if alert.campaign else None,
            },
        )

    # ── Publishing ───────────────────────────────────────────────────────────

    async def _publish(self, msg: RadarPushMessage) -> None:
        """Publish a RadarPushMessage to q.push.deliver."""
        await self._publish_exchange.publish(
            aio_pika.Message(
                body=msg.model_dump_json().encode(),
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            ),
            routing_key="",
        )
        log.info(
            "radar.published",
            user_id=msg.user_id,
            alert_type=msg.alert_type,
            severity=msg.severity,
            channels=msg.channels,
        )

    # ── Audit logging ────────────────────────────────────────────────────────

    async def _log_radar_event(
        self,
        msg: RadarPushMessage,
        item: WatchlistItem,
        channel: str | None,
    ) -> None:
        """Insert a radar_events row for audit trail."""
        try:
            async with self._pool.acquire() as conn:
                await conn.execute(
                    INSERT_RADAR_EVENT_SQL,
                    msg.user_id,
                    item.id,
                    msg.alert_type,
                    msg.severity,
                    msg.title,
                    msg.body,
                    json.dumps(msg.metadata),
                    channel,
                )
        except Exception:
            log.exception("radar.event_log_failed", user_id=msg.user_id, alert_type=msg.alert_type)
