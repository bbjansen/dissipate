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
from campaign_detection.layer1.temporal import detect_temporal_co_action
from campaign_detection.layer1.burst import detect_burst, detect_burst_multi_baseline, BASELINE_24H, BASELINE_7D, BASELINE_30D
from campaign_detection.layer1.co_signals import detect_co_signals, DEFAULT_WINDOWS_HOURS
from campaign_detection.layer1.similarity import detect_co_text_paraphrase, detect_co_hashtag_variant
from campaign_detection.candidate import upsert_campaign_candidate
from campaign_detection.config import load_similarity_config, SimilarityConfig
from campaign_detection.scoring import compute_confidence, compute_ccm_delta
from campaign_detection.state_machine import transition, CampaignState
from campaign_detection.layer2.leiden import build_graph, run_leiden, filter_communities

logger = logging.getLogger("campaign_detection")

RABBITMQ_URL = os.environ.get("RABBITMQ_URL", "amqp://guest:guest@localhost:5672")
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
        self._recent_alerts: dict[str, float] = {}  # campaign_id -> timestamp
        self._alert_throttle_window = 900  # seconds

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
                self._alert_connection = await aio_pika.connect_robust(RABBITMQ_URL)
                self._alert_channel = await self._alert_connection.channel()
                self._alert_exchange = await self._alert_channel.declare_exchange(
                    'alerts.trigger', aio_pika.ExchangeType.TOPIC, durable=True,
                )
            await self._alert_exchange.publish(
                aio_pika.Message(body=body.encode(), content_type='application/json'),
                routing_key='alert.campaign.detected',
            )
            logger.info("Published campaign alert to alerts.trigger")
        except Exception:
            logger.exception("Failed to publish campaign alert")

    # ── Layer 1: per-message handler ─────────────────────────────────────

    async def handle_message(self, message: aio_pika.IncomingMessage) -> None:
        """Process a single observation from ingest.valid."""
        async with message.process():
            try:
                body = json.loads(message.body.decode())
                await self._run_layer1(body)
            except Exception:
                logger.exception("Layer 1 processing failed")

    async def _run_layer1(self, body: dict[str, Any]) -> None:
        observation_id = body.get("observation_id")
        platform_author_id = body.get("platform_author_id", "")

        # Run all Layer 1 detectors
        temporal_flags = await detect_temporal_co_action(
            self.pool, observation_id,
        )
        co_signal_flags = await detect_co_signals(
            self.pool,
            platform_author_id=platform_author_id or None,
            windows_hours=DEFAULT_WINDOWS_HOURS,
        )

        # Burst detection across multiple baselines (24h, 7d, 30d)
        burst_flags = await self._check_burst(platform_author_id)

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

        # Window breadth bonus: signals detected across multiple time windows
        # indicate more robust coordination evidence. Each distinct window beyond
        # the first adds 0.03 to confidence (capped at 0.10 by compute_confidence).
        distinct_windows = {f.get("window_hours") for f in all_flags if f.get("window_hours") is not None}
        distinct_baselines = {f.get("baseline_label") for f in all_flags if f.get("baseline_label") is not None}
        total_distinct_windows = len(distinct_windows | distinct_baselines)
        window_breadth_bonus = max(0.0, (total_distinct_windows - 1) * 0.03)

        # Collect p-values from all Layer 1 flags for Holm-Bonferroni correction.
        # Each flag may carry a p_value field from its statistical test.
        flag_pvalues: list[tuple[str, float]] = []
        for flag in all_flags:
            p = flag.get("p_value")
            if p is not None:
                flag_pvalues.append((flag["type"], float(p)))

        # Compute confidence with content dimension + CCM + window breadth + p-values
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
                        # Collect window metadata for the alert
                        active_windows = sorted(distinct_windows - {None}) if distinct_windows else []
                        active_baselines = sorted(distinct_baselines - {None}) if distinct_baselines else []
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
                                "window_breadth_bonus": window_breadth_bonus,
                            },
                            "campaign": {
                                "campaign_id": campaign_id,
                                "member_count": len(member_ids),
                                "signal_count": len(all_flags),
                            },
                            "analysis_windows": {
                                "co_signal_windows_hours": active_windows,
                                "burst_baselines": active_baselines,
                                "window_breadth_bonus": window_breadth_bonus,
                            },
                        })
                        await self._publish_alert(alert_body)

    async def _check_burst(self, platform_author_id: str) -> list[dict[str, Any]]:
        """Fetch recent posting rate for an author and check for burst across
        multiple baselines (24h, 7d, 30d).

        Returns a list of burst flags (one per baseline that triggered). A burst
        detected against 30d but not 24h indicates a longer-term shift in posting
        behavior rather than a momentary spike.
        """
        if not platform_author_id:
            return []

        # Baseline intervals in hours and their SQL interval strings
        baseline_configs = [
            (BASELINE_24H, "24 hours"),
            (BASELINE_7D, "7 days"),
            (BASELINE_30D, "30 days"),
        ]

        baselines: dict[str, list[float]] = {}
        current: int | None = None

        async with self.pool.acquire() as conn:
            for label, interval_str in baseline_configs:
                rows = await conn.fetch(f"""
                    SELECT COUNT(*) AS cnt
                    FROM cd_observations
                    WHERE platform_author_id = $1
                      AND observed_at > NOW() - INTERVAL '{interval_str}'
                      AND deleted_at IS NULL
                    GROUP BY DATE_TRUNC('minute', observed_at) - (
                        (EXTRACT(MINUTE FROM observed_at)::int % 5) * INTERVAL '1 minute'
                    )
                    ORDER BY 1
                """, platform_author_id)

                if len(rows) < 2:
                    continue

                baselines[label] = [float(r["cnt"]) for r in rows[:-1]]
                # current count is always the latest bucket (same across baselines)
                if current is None:
                    current = int(rows[-1]["cnt"])

        if current is None or not baselines:
            return []

        return detect_burst_multi_baseline(current, baselines)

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
                RABBITMQ_URL.split("@")[-1], DATABASE_URL.split("@")[-1], LAYER2_INTERVAL_S)

    pool = await create_pool(DATABASE_URL)
    engine = DetectionEngine(pool)

    # Connect AMQP consumer for Layer 1
    connection = await create_consumer(RABBITMQ_URL, QUEUE_NAME, engine.handle_message)

    # Start Layer 2 batch loop
    layer2_task = asyncio.create_task(engine.layer2_loop())

    # Start health check server
    from shared.health import start_health_server
    health_server, _health_task = start_health_server(
        "campaign_detection",
        amqp_check=lambda: connection is not None and not connection.is_closed,
        db_check=lambda: pool is not None and pool.get_size() > 0,
    )

    # Handle shutdown signals
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, engine.request_shutdown)

    logger.info("Campaign detection engine running")
    await engine._shutdown.wait()

    # Graceful shutdown
    logger.info("Shutting down")
    await health_server.stop()
    layer2_task.cancel()
    if engine._alert_connection is not None and not engine._alert_connection.is_closed:
        await engine._alert_connection.close()
    await connection.close()
    await pool.close()
    logger.info("Shutdown complete")


if __name__ == "__main__":
    asyncio.run(main())
