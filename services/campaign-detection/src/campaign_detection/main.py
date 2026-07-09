"""Campaign Detection Engine — main entry point.

Connects to RabbitMQ (ingest.valid queue, NOT analysis.ready) and PostgreSQL,
then runs Layer 1 detection on every incoming observation. When enough signals
accumulate, upserts campaign candidates and auto-promotes to ``detected``
when confidence crosses the 0.5 threshold.

Layer 2 (Leiden graph analysis) runs on a batch interval as a background task.

Environment variables:
    RABBITMQ_URL        RabbitMQ connection string  (default: amqp://guest:guest@localhost:5672)
    DATABASE_URL        PostgreSQL connection string (default: postgresql://dissipate:dissipate_dev@localhost:5432/dissipate)
    LAYER2_INTERVAL_S   Seconds between Layer 2 batch cycles (default: 900 = 15 min)
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import signal
import time
from typing import Any

import aio_pika
import asyncpg

from campaign_detection.consumer import create_consumer
from campaign_detection.db import create_pool
from shared.config import get_rabbitmq_url
from shared.signing import (
    ReplayCache,
    ReplayedMessageError,
    SigningConfig,
    SigningError,
    sign_payload,
    verify_headers,
)
from shared.validation import (
    body_fingerprint,
    publish_dead_letter,
    validate_or_deadletter,
)
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


# Max text excerpt accepted from ingest.valid → q.dedup.  Larger than
# this is treated as an attempt to push LLM token usage; the validator
# upstream should already enforce this but the consumer must defend in
# depth.
_MAX_TEXT = 50_000


class IngestValidPayload(BaseModel):
    """Mirror of the TypeScript ``IngestValidMessage`` published by the
    ingestion API after dedup + DP noise injection.

    Fields not used by Layer 1 are accepted as-is but bounded.  The
    fields actually consumed downstream (observation_id, platform,
    platform_author_id, observed_at, text_hash, hashtags, urls) carry
    tighter caps because they feed graph/text similarity SQL queries.
    """

    model_config = ConfigDict(extra="forbid", str_max_length=_MAX_TEXT)

    # Identity / routing
    observation_id: str = Field(max_length=128)
    event_id: str = Field(max_length=128)
    collector_id: str = Field(max_length=128)
    collector_trust_score: float = Field(ge=0.0, le=1.0)
    platform: str = Field(max_length=32)
    tier: Literal["tier2", "tier3"]
    received_at: str = Field(max_length=64)
    is_first_seen: bool
    dp_epsilon: float
    analysis_stages: list[str] = Field(max_length=32)

    # Observation core
    platform_post_id: str = Field(max_length=128)
    platform_author_id: str = Field(max_length=128)
    observed_at: str = Field(max_length=64)
    obs_type: str = Field(max_length=32)

    text_hash: str | None = Field(default=None, max_length=128)
    text_length: int | None = Field(default=None, ge=0, le=_MAX_TEXT)
    text_excerpt: str | None = Field(default=None, max_length=_MAX_TEXT)
    language: str | None = Field(default=None, max_length=16)

    likes: int = Field(ge=0)
    reposts: int = Field(ge=0)
    replies: int = Field(ge=0)
    quotes: int = Field(ge=0)
    views: int = Field(ge=0)

    hashtags: list[str] = Field(default_factory=list, max_length=512)
    urls: list[str] = Field(default_factory=list, max_length=512)
    cascade_depth: int = Field(ge=0)
    cascade_root_id: str | None = Field(default=None, max_length=128)
    reply_to_id: str | None = Field(default=None, max_length=128)
    media_count: int = Field(ge=0)
    has_url: bool
    has_media: bool

    stego_flag: bool
    stego_score: float | None = Field(default=None, ge=0.0, le=1.0)

    account_creation_date: str | None = Field(default=None, max_length=64)
    followers: int = Field(ge=0)
    following: int = Field(ge=0)
    posting_regularity: float | None = Field(default=None)

    trace_id: str | None = Field(default=None, max_length=128)
from campaign_detection.layer1.temporal import detect_temporal_co_action
from campaign_detection.layer1.burst import detect_burst
from campaign_detection.layer1.co_signals import detect_co_signals
from campaign_detection.layer1.similarity import detect_co_text_paraphrase, detect_co_hashtag_variant
from campaign_detection.candidate import upsert_campaign_candidate
from campaign_detection.config import load_similarity_config, SimilarityConfig
from campaign_detection.scoring import compute_confidence, compute_ccm_delta

from campaign_detection.layer2.leiden import build_graph, run_leiden, filter_communities

logger = logging.getLogger("campaign_detection")

AMQP_URL = os.environ.get("AMQP_URL") or get_rabbitmq_url("campaign_detection")
DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    "postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev",
)
QUEUE_NAME = "q.dedup"
LAYER2_INTERVAL_S = int(os.environ.get("LAYER2_INTERVAL_S", "900"))
MODEL_VERSION = "campaign-detection-v0.1.0"

# ── Auto-promote SQL ─────────────────────────────────────────────────────────

PROMOTE_SQL = """
UPDATE cd_campaigns
SET state = 'detected', state_changed_at = NOW(), updated_at = NOW()
WHERE id = $1 AND state = 'candidate'
RETURNING id
"""

AUTO_ARCHIVE_SQL = """
UPDATE cd_campaigns
SET state = 'archived', state_changed_at = NOW(), updated_at = NOW()
WHERE state = 'candidate'
  AND confidence_score < 0.3
  AND created_at < NOW() - INTERVAL '7 days'
RETURNING id
"""

# ── Layer 2 edge export ──────────────────────────────────────────────────────

EDGE_EXPORT_SQL = """
SELECT
    o1.platform_author_id AS source,
    o2.platform_author_id AS target,
    CASE
        WHEN o1.text_hash IS NOT NULL AND o1.text_hash = o2.text_hash THEN 1.0
        WHEN o1.reply_to_id IS NOT NULL AND o1.reply_to_id = o2.reply_to_id THEN 0.6
        ELSE 0.3
    END AS weight
FROM cd_observations o1
JOIN cd_observations o2
    ON o1.platform_author_id < o2.platform_author_id
    AND ABS(EXTRACT(EPOCH FROM o1.observed_at - o2.observed_at)) < $1
WHERE o1.observed_at > NOW() - make_interval(hours => $2)
  AND o2.observed_at > NOW() - make_interval(hours => $2)
  AND o1.deleted_at IS NULL
  AND o2.deleted_at IS NULL
LIMIT 500000
"""

UPDATE_CAMPAIGN_L2_SQL = """
UPDATE cd_campaigns
SET layer2_score = $2,
    confidence_score = $3,
    updated_at = NOW()
WHERE id = $1
"""


class DetectionEngine:
    """Orchestrates Layer 1 message handling and Layer 2 batch cycles."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self.pool = pool
        self._shutdown = asyncio.Event()
        self._similarity_config: SimilarityConfig | None = None
        self._alert_connection: aio_pika.abc.AbstractRobustConnection | None = None
        self._alert_channel: aio_pika.abc.AbstractChannel | None = None
        self._alert_exchange: aio_pika.abc.AbstractExchange | None = None
        self._deep_exchange: aio_pika.abc.AbstractExchange | None = None
        self._recent_alerts: dict[str, float] = {}  # campaign_id -> timestamp
        self._alert_throttle_window = 900  # seconds
        self._signing_config: SigningConfig = SigningConfig.from_env()
        # The consumer channel is set by the connector helper after
        # create_consumer returns so handle_message can publish to the
        # quarantine DLQ when verification or schema validation fails.
        self._consumer_channel: aio_pika.abc.AbstractChannel | None = None
        self._replay_cache: ReplayCache | None = None

    def attach_consumer_channel(
        self,
        channel: aio_pika.abc.AbstractChannel,
        replay_cache: ReplayCache | None = None,
    ) -> None:
        """Wire the consumer channel + (optional) replay cache after connect."""
        self._consumer_channel = channel
        self._replay_cache = replay_cache

    def _cleanup_stale_alerts(self) -> None:
        """Remove alert throttle entries older than the throttle window (15 min)."""
        now = time.time()
        stale = [k for k, ts in self._recent_alerts.items()
                 if now - ts > self._alert_throttle_window]
        for k in stale:
            del self._recent_alerts[k]

    async def _get_similarity_config(self) -> SimilarityConfig:
        if self._similarity_config is None:
            self._similarity_config = await load_similarity_config(self.pool)
        return self._similarity_config

    async def _publish_alert(self, body: str) -> None:
        """Publish alert to alerts.trigger exchange."""
        try:
            if self._alert_channel is None or self._alert_channel.is_closed:
                # Close leaked old connection if it exists
                if self._alert_connection is not None and not self._alert_connection.is_closed:
                    try:
                        await self._alert_connection.close()
                    except Exception:
                        pass
                self._alert_connection = await aio_pika.connect_robust(AMQP_URL)
                self._alert_channel = await self._alert_connection.channel()
                self._alert_exchange = await self._alert_channel.declare_exchange(
                    'alerts.trigger', aio_pika.ExchangeType.TOPIC, durable=True,
                )
            if self._alert_exchange is None:
                return
            body_bytes = body.encode()
            signing_headers = sign_payload(self._signing_config, body_bytes)
            await self._alert_exchange.publish(
                aio_pika.Message(
                    body=body_bytes,
                    content_type='application/json',
                    headers=signing_headers or None,
                ),
                routing_key='alert.campaign.detected',
            )
            logger.info("Published campaign alert to alerts.trigger")
        except Exception:
            logger.exception("Failed to publish campaign alert")

    async def _publish_deep_analysis(self, campaign_id: str) -> None:
        """Trigger Tier-2 LLM deep analysis for a newly-detected campaign.

        Without this, campaigns get NO narrative/tactic/actor analysis — the
        deep-analysis service only ever received ml-ensemble's
        ``high_coordination`` account events, never a ``campaign_detected``
        one. Reuses the alert connection/channel and declares the
        ``analysis.deep`` topic exchange (bound to q.deep_analysis with '#').
        The message carries only the fields the worker's schema allows
        (``extra='forbid'``): trigger_type + campaign_id.
        """
        try:
            if self._alert_channel is None or self._alert_channel.is_closed:
                if self._alert_connection is None or self._alert_connection.is_closed:
                    self._alert_connection = await aio_pika.connect_robust(AMQP_URL)
                self._alert_channel = await self._alert_connection.channel()
                self._deep_exchange = None  # re-declare on the fresh channel
            if self._deep_exchange is None:
                self._deep_exchange = await self._alert_channel.declare_exchange(
                    'analysis.deep', aio_pika.ExchangeType.TOPIC, durable=True,
                )
            body = json.dumps({
                "trigger_type": "campaign_detected",
                "campaign_id": campaign_id,
            }).encode()
            signing_headers = sign_payload(self._signing_config, body)
            await self._deep_exchange.publish(
                aio_pika.Message(
                    body=body,
                    content_type='application/json',
                    headers=signing_headers or None,
                ),
                routing_key='campaign.deep_analysis.campaign',
            )
            logger.info("Triggered deep analysis for campaign %s", campaign_id)
        except Exception:
            logger.exception("Failed to trigger deep analysis for %s", campaign_id)

    # ── Layer 1: per-message handler ─────────────────────────────────────

    async def handle_message(self, message: aio_pika.IncomingMessage) -> None:
        """Process a single observation from q.dedup with signed/validated input.

        Flow:
            1. verify HMAC signature → reject + DLQ on failure
            2. replay-check the nonce → reject + DLQ on duplicate
            3. parse + schema-validate with Pydantic → DLQ on failure
            4. run Layer 1 detectors; ack only after _run_layer1 returns
        """
        # 1) Signature.  Without this check the downstream LLM (deep
        #    analysis) trigger can be coerced by anyone with publish
        #    rights on q.dedup.
        try:
            timestamp, nonce = verify_headers(
                self._signing_config,
                message.body,
                dict(message.headers or {}),
            )
            if self._replay_cache is not None and nonce:
                fresh = await self._replay_cache.check_and_record(nonce)
                if not fresh:
                    raise ReplayedMessageError(f"nonce {nonce[:8]}… already seen")
        except SigningError as exc:
            logger.warning(
                "campaign_detection.signature_rejected error=%s detail=%s hash=%s",
                type(exc).__name__,
                exc,
                body_fingerprint(message.body),
            )
            if self._consumer_channel is not None:
                try:
                    await publish_dead_letter(
                        self._consumer_channel,
                        source_queue=QUEUE_NAME,
                        body=message.body,
                        reason=f"signing:{type(exc).__name__}",
                    )
                except Exception:
                    logger.exception("campaign_detection.dlq_publish_failed")
            await message.ack()
            return

        # 2) Schema-validate against the ingest message shape.  Any
        #    payload that doesn't fit the contract is poison and goes
        #    to DLQ — silent acceptance previously allowed an attacker
        #    to flood Layer 1 with garbage that pivoted into LLM calls.
        if self._consumer_channel is None:
            logger.error("campaign_detection.no_consumer_channel — dropping message")
            await message.ack()
            return

        validated = await validate_or_deadletter(
            IngestValidPayload,
            message.body,
            channel=self._consumer_channel,
            source_queue=QUEUE_NAME,
        )
        if validated is None:
            await message.ack()
            return

        try:
            # model_dump preserves the typed view but the rest of
            # _run_layer1 is dict-based, so feed it the dict form.
            await self._run_layer1(validated.model_dump())
            await message.ack()
        except Exception:
            logger.exception("Layer 1 processing failed")
            await message.nack(requeue=not message.redelivered)

    async def _run_layer1(self, body: dict[str, Any]) -> None:
        observation_id = body.get("observation_id")
        platform_author_id = body.get("platform_author_id", "")

        # Run all Layer 1 detectors
        temporal_flags = await detect_temporal_co_action(
            self.pool, observation_id,
        )

        # Multi-window co-signal detection: 1h (real-time), 7d, 30d
        co_signal_flags: list[dict[str, Any]] = []
        for window_h in (1, 168, 720):
            window_flags = await detect_co_signals(
                self.pool,
                lookback_hours=window_h,
                platform_author_id=platform_author_id or None,
            )
            co_signal_flags.extend(window_flags)

        # Multi-baseline burst detection: 24h, 7d, 30d
        burst_flags = await self._check_burst_multi(platform_author_id)

        all_flags: list[dict[str, Any]] = []
        all_flags.extend(temporal_flags)
        all_flags.extend(co_signal_flags)
        all_flags.extend(burst_flags)

        # Similarity signals (pg_trgm)
        sim_config = await self._get_similarity_config()
        window_start = body.get("observed_at")
        if window_start and isinstance(window_start, str):
            from datetime import datetime, timezone, timedelta
            try:
                observed_at = datetime.fromisoformat(window_start.replace("Z", "+00:00"))
            except ValueError:
                observed_at = datetime.now(timezone.utc)
            sim_window = observed_at - timedelta(hours=sim_config.paraphrase_window_hours)
        else:
            from datetime import datetime, timezone, timedelta
            sim_window = datetime.now(timezone.utc) - timedelta(hours=sim_config.paraphrase_window_hours)

        platform = body.get("platform", "")
        if platform:
            paraphrase_flags = await detect_co_text_paraphrase(
                self.pool, sim_config, platform=platform, window_start=sim_window,
            )
            hashtag_flags = await detect_co_hashtag_variant(
                self.pool, sim_config, platform=platform, window_start=sim_window,
            )
            all_flags.extend(paraphrase_flags)
            all_flags.extend(hashtag_flags)

        if not all_flags:
            return

        # Collect all peer author IDs from signals
        member_ids: set[str] = set()
        for flag in all_flags:
            member_ids.update(flag.get("peer_ids", []))
        if platform_author_id:
            member_ids.add(platform_author_id)

        if len(member_ids) < 2:
            return

        # Compute Layer 1 score as mean of flag confidences
        layer1_score = sum(f["confidence"] for f in all_flags) / len(all_flags)

        # Collect hashtags and URLs from the current observation for consolidation
        obs_hashtags = body.get("hashtags") or []
        obs_urls = body.get("urls") or []

        # Upsert campaign candidate (Jaccard merge if overlapping)
        campaign_id = await upsert_campaign_candidate(
            self.pool,
            member_account_ids=list(member_ids),
            signal_flags=all_flags,
            layer1_score=layer1_score,
            detection_model_version=MODEL_VERSION,
            primary_hashtags=obs_hashtags,
            primary_urls=obs_urls,
            hashtag_jaccard_threshold=sim_config.hashtag_jaccard_merge,
            url_jaccard_threshold=sim_config.url_jaccard_merge,
        )

        # Content score: mean confidence of content-related signals
        content_signals = [f for f in all_flags if f["type"] in ("co_text_paraphrase", "co_hashtag_variant", "co_tweet")]
        content_score = sum(f["confidence"] for f in content_signals) / len(content_signals) if content_signals else 0.0

        # Compute CCM delta for causal coordination detection
        try:
            ccm_delta = await compute_ccm_delta(
                self.pool,
                member_account_ids=list(member_ids),
            )
        except Exception:
            logger.debug("CCM delta computation failed for L1, defaulting to 0.0")
            ccm_delta = 0.0

        # Collect p-values from all Layer 1 flags for Holm-Bonferroni correction.
        # Each flag may carry a p_value field from its statistical test.
        flag_pvalues: list[tuple[str, float]] = []
        for flag in all_flags:
            p = flag.get("p_value")
            if p is not None:
                flag_pvalues.append((flag["type"], float(p)))

        # Compute window breadth bonus from multi-window signal metadata.
        # Signals detected across multiple analysis windows (co-signal windows
        # and burst baselines) indicate more robust coordination evidence.
        distinct_co_windows: set[int] = set()
        distinct_burst_baselines: set[str] = set()
        for flag in all_flags:
            wh = flag.get("window_hours")
            if wh is not None:
                distinct_co_windows.add(wh)
            bl = flag.get("baseline_label")
            if bl is not None:
                distinct_burst_baselines.add(bl)
        window_breadth = len(distinct_co_windows) + len(distinct_burst_baselines) - 1
        window_breadth_bonus = min(0.03 * max(window_breadth - 1, 0), 0.10)

        # Compute confidence with content dimension + CCM + p-value correction
        result = compute_confidence(
            structural=0.0,
            temporal=layer1_score,
            content=content_score,
            behavioral=0.0,
            ccm_delta=ccm_delta,
            flag_pvalues=flag_pvalues or None,
            window_breadth_bonus=window_breadth_bonus,
        )

        # Auto-promote to detected if confidence >= 0.5
        if result["triggers_detected"]:
            async with self.pool.acquire() as conn:
                promoted = await conn.fetchrow(PROMOTE_SQL, campaign_id)
                if promoted:
                    logger.info("Campaign %s promoted to detected (confidence %.3f)",
                                campaign_id, result["confidence_score"])

                    # Publish campaign alert (with throttle cleanup)
                    self._cleanup_stale_alerts()
                    now = time.time()
                    if campaign_id in self._recent_alerts and now - self._recent_alerts[campaign_id] < self._alert_throttle_window:
                        logger.debug("Skipping alert for %s (throttled)", campaign_id)
                    else:
                        self._recent_alerts[campaign_id] = now
                        alert_body = json.dumps({
                            "alert_type": "campaign_detected",
                            "entity_type": "campaign",
                            "entity_id": campaign_id,
                            "severity": "high" if result["confidence_score"] >= 0.7 else "medium",
                            "title": f"Campaign detected — {len(member_ids)} accounts, confidence {result['confidence_score']:.0%}",
                            "body": f"Automated detection flagged {len(member_ids)} coordinated accounts with {len(all_flags)} signals. Layer 1 score: {layer1_score:.2f}.",
                            "scores": {
                                "confidence": result["confidence_score"],
                                "layer1": layer1_score,
                            },
                            "campaign": {
                                "campaign_id": campaign_id,
                                "member_count": len(member_ids),
                                "signal_count": len(all_flags),
                            },
                        })
                        await self._publish_alert(alert_body)

                    # Fire the Tier-2 LLM deep-analysis trigger regardless of the
                    # alert throttle — narrative/tactic analysis should run once
                    # per promotion even if the notification was rate-limited.
                    await self._publish_deep_analysis(campaign_id)

    async def _check_burst_multi(self, platform_author_id: str) -> list[dict[str, Any]]:
        """Run burst detection against 24h, 7d, and 30d baselines.

        Returns a list of burst flag dicts (one per baseline that triggers).
        Each flag carries a ``baseline_label`` for window-breadth analysis.
        """
        if not platform_author_id:
            return []

        baselines = [
            ("24h", "24 hours"),
            ("7d", "7 days"),
            ("30d", "30 days"),
        ]

        flags: list[dict[str, Any]] = []
        for label, interval in baselines:
            async with self.pool.acquire() as conn:
                rows = await conn.fetch("""
                    SELECT COUNT(*) AS cnt
                    FROM cd_observations
                    WHERE platform_author_id = $1
                      AND observed_at > NOW() - INTERVAL '{}'
                      AND deleted_at IS NULL
                    GROUP BY DATE_TRUNC('minute', observed_at) - (
                        (EXTRACT(MINUTE FROM observed_at)::int % 5) * INTERVAL '1 minute'
                    )
                    ORDER BY 1
                """.format(interval), platform_author_id)

            if len(rows) < 2:
                continue

            baseline = [float(r["cnt"]) for r in rows[:-1]]
            current = int(rows[-1]["cnt"])
            flag = detect_burst(current, baseline, baseline_label=label)
            if flag is not None:
                flags.append(flag)

        return flags

    # ── Layer 2: batch graph analysis ────────────────────────────────────

    async def refresh_text_similarity(self) -> None:
        """Create co_posts_text edges from embedding cosine similarity (pgvector)."""
        try:
            async with self.pool.acquire() as conn:
                new_edges = await conn.fetchval(
                    "SELECT refresh_embedding_similarity_edges($1, $2, $3)",
                    0.85,  # cosine similarity threshold
                    7,     # lookback days
                    5000,  # max edges per cycle
                )
                if new_edges and new_edges > 0:
                    logger.info("embedding_similarity_edges_created: %d new edges", new_edges)
        except Exception:
            logger.exception("embedding_similarity_refresh_failed")

    async def run_layer2_cycle(self) -> None:
        """Run a single Layer 2 Leiden community detection cycle."""
        logger.info("Layer 2 batch cycle starting")

        async with self.pool.acquire() as conn:
            edge_rows = await conn.fetch(EDGE_EXPORT_SQL, 30, 24)

        if not edge_rows:
            logger.info("Layer 2: no edges found, skipping")
            return

        edges = [
            (row["source"], row["target"], row["weight"])
            for row in edge_rows
        ]

        graph = build_graph(edges)
        partition = run_leiden(graph)
        clusters = filter_communities(graph, partition)

        logger.info("Layer 2: found %d communities from %d edges", len(clusters), len(edges))

        for cluster in clusters:
            # Upsert each cluster as a campaign candidate
            campaign_id = await upsert_campaign_candidate(
                self.pool,
                member_account_ids=cluster["platform_author_ids"],
                signal_flags=[{
                    "type": "leiden_community",
                    "confidence": cluster["layer2_score"],
                    "edge_density": cluster["edge_density"],
                    "modularity": cluster["community_modularity"],
                }],
                layer1_score=0.0,
                detection_model_version=MODEL_VERSION,
            )

            # Compute CCM delta for causal coordination detection
            try:
                ccm_delta = await compute_ccm_delta(
                    self.pool,
                    member_account_ids=cluster["platform_author_ids"],
                )
            except Exception:
                logger.debug("CCM delta computation failed for cluster, defaulting to 0.0")
                ccm_delta = 0.0

            # Re-score with structural dimension + CCM
            result = compute_confidence(
                structural=cluster["layer2_score"],
                temporal=0.0,
                content=0.0,
                behavioral=0.0,
                ccm_delta=ccm_delta,
            )

            async with self.pool.acquire() as conn:
                await conn.execute(
                    UPDATE_CAMPAIGN_L2_SQL,
                    campaign_id,
                    cluster["layer2_score"],
                    result["confidence_score"],
                )

                if result["triggers_detected"]:
                    promoted = await conn.fetchrow(PROMOTE_SQL, campaign_id)
                    if promoted:
                        logger.info("Campaign %s promoted to detected via Layer 2 (score %.3f)",
                                    campaign_id, result["confidence_score"])

                        # Publish campaign alert (with throttle cleanup)
                        self._cleanup_stale_alerts()
                        now = time.time()
                        if campaign_id in self._recent_alerts and now - self._recent_alerts[campaign_id] < self._alert_throttle_window:
                            logger.debug("Skipping alert for %s (throttled)", campaign_id)
                        else:
                            self._recent_alerts[campaign_id] = now
                            member_count = len(cluster["platform_author_ids"])
                            alert_body = json.dumps({
                                "alert_type": "campaign_detected",
                                "entity_type": "campaign",
                                "entity_id": campaign_id,
                                "severity": "high" if result["confidence_score"] >= 0.7 else "medium",
                                "title": f"Campaign detected — {member_count} accounts, confidence {result['confidence_score']:.0%}",
                                "body": f"Layer 2 Leiden analysis detected {member_count} coordinated accounts. Structural score: {cluster['layer2_score']:.2f}.",
                                "scores": {
                                    "confidence": result["confidence_score"],
                                    "layer2": cluster["layer2_score"],
                                },
                                "campaign": {
                                    "campaign_id": campaign_id,
                                    "member_count": member_count,
                                    "edge_density": cluster["edge_density"],
                                },
                            })
                            await self._publish_alert(alert_body)

    async def auto_archive_stale_candidates(self) -> None:
        """Archive candidates below 0.3 confidence after 7 days."""
        async with self.pool.acquire() as conn:
            archived = await conn.fetch(AUTO_ARCHIVE_SQL)
            if archived:
                logger.info("Auto-archived %d stale candidates", len(archived))

    # ── Lifecycle ────────────────────────────────────────────────────────

    async def layer2_loop(self) -> None:
        """Periodically run Layer 2 batch analysis."""
        while not self._shutdown.is_set():
            try:
                await self.refresh_text_similarity()
                await self.run_layer2_cycle()
                await self.auto_archive_stale_candidates()
            except Exception:
                logger.exception("Layer 2 cycle failed")
            try:
                await asyncio.wait_for(self._shutdown.wait(), timeout=LAYER2_INTERVAL_S)
                break
            except asyncio.TimeoutError:
                pass

    def request_shutdown(self) -> None:
        self._shutdown.set()


async def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )

    logger.info("Starting campaign detection engine")
    logger.info("AMQP: %s | DB: %s | Layer2 interval: %ds",
                AMQP_URL.split("@")[-1], DATABASE_URL.split("@")[-1], LAYER2_INTERVAL_S)

    pool = await create_pool(DATABASE_URL)
    engine = DetectionEngine(pool)

    # Connect AMQP consumer for Layer 1
    connection, consumer_channel = await create_consumer(
        AMQP_URL, QUEUE_NAME, engine.handle_message,
    )

    # Optional Redis-backed replay protection on the consumer channel.
    replay_cache: ReplayCache | None = None
    redis_url = os.environ.get("REDIS_URL")
    if redis_url:
        try:
            import redis.asyncio as redis_async
            redis_client = redis_async.from_url(redis_url, decode_responses=True)
            replay_cache = ReplayCache(
                redis_client,
                ttl_seconds=engine._signing_config.max_skew_seconds,
            )
            logger.info("campaign_detection.replay_protection_enabled")
        except Exception as exc:
            logger.warning("campaign_detection.replay_cache_init_failed: %s", exc)
    engine.attach_consumer_channel(consumer_channel, replay_cache)

    # Start Layer 2 batch loop
    layer2_task = asyncio.create_task(engine.layer2_loop())

    # Handle shutdown signals
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, engine.request_shutdown)

    logger.info("Campaign detection engine running")
    await engine._shutdown.wait()

    # Graceful shutdown
    logger.info("Shutting down")
    layer2_task.cancel()
    if engine._alert_connection is not None and not engine._alert_connection.is_closed:
        await engine._alert_connection.close()
    await connection.close()
    await pool.close()
    logger.info("Shutdown complete")


if __name__ == "__main__":
    asyncio.run(main())
