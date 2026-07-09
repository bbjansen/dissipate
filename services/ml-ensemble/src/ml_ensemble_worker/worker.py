# SPDX-License-Identifier: AGPL-3.0-only
"""MLEnsembleWorker — bot/coordination scoring per spec section 2.8."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Optional

import aio_pika
import asyncpg
import numpy as np
import structlog

from shared.base_worker import BaseWorker
from shared.events import AnalysisReadyMessage

from .features import assemble_feature_vector
from .models import create_stub_models, load_mlp_model, load_xgb_model, LEGACY_FEATURE_VECTOR_LENGTH

log = structlog.get_logger()

# Alert thresholds per spec
AUTOMATION_ALERT_THRESHOLD = 0.8
COORDINATION_ALERT_THRESHOLD = 0.7
HIGH_SEVERITY_THRESHOLD = 0.9


class MLEnsembleWorker(BaseWorker):
    """Runs the MLP + XGBoost ensemble for bot/coordination scoring.

    Extends ``BaseWorker`` from shared — handles queue consumption,
    stage filtering, and completion publishing automatically.
    """

    # ── abstract property implementations ────────────────────────────────

    @property
    def worker_name(self) -> str:
        return "ml_score"

    @property
    def queue_name(self) -> str:
        return "q.feature.ml_score"

    @property
    def prefetch_count(self) -> int:
        return 10

    @property
    def stage_name(self) -> str:
        return "ml_score"

    # ── init ─────────────────────────────────────────────────────────────

    def __init__(self) -> None:
        super().__init__()
        self._mlp = None
        self._xgb = None
        self._alerts_exchange: Optional[aio_pika.abc.AbstractExchange] = None

    # ── lifecycle ────────────────────────────────────────────────────────

    async def start(self) -> None:
        """Load models before starting the consumer loop."""
        create_stub_models()

        self._mlp = load_mlp_model()
        self._xgb = load_xgb_model()
        log.info("models_loaded")

        # Call parent start — connects, consumes, and waits for shutdown.
        # The alerts exchange is declared eagerly in _post_connect.
        await super().start()

    async def _post_connect(self) -> None:
        """Declare the alerts exchange once after the channel is ready."""
        if self._channel and not self._channel.is_closed:
            self._alerts_exchange = await self._channel.declare_exchange(
                "alerts.trigger",
                aio_pika.ExchangeType.TOPIC,
                durable=True,
            )
            log.info("alerts_exchange_declared")

    # ── core processing (called by BaseWorker._on_message) ───────────────

    async def process(
        self,
        msg: AnalysisReadyMessage,
        pool: asyncpg.Pool,
    ) -> bool:
        logger = log.bind(
            observation_id=msg.observation_id,
            platform=msg.platform,
            trace_id=msg.trace_id,
        )

        # Resolve the platform_author_id for this observation
        author_info = await self._get_author_info(pool, msg.observation_id)
        if author_info is None:
            logger.warning("observation_has_no_author")
            return False

        platform_author_id = author_info["platform_author_id"]
        platform = author_info["platform"]

        # Steps 1-4: Assemble feature vector
        features = await assemble_feature_vector(pool, platform_author_id, platform)
        if features is None:
            logger.warning("feature_assembly_failed")
            return False

        # Step 5: Run ensemble
        # Models trained on 13 features may reject 18-feature input.
        # Fall back to legacy (first 13) features if the full vector fails.
        X = features.reshape(1, -1)
        try:
            mlp_proba = self._mlp.predict_proba(X)[0]
            xgb_proba = self._xgb.predict_proba(X)[0]
        except (ValueError, Exception) as exc:
            logger.warning(
                "model_dimension_mismatch_falling_back_to_legacy",
                full_features=features.shape[0],
                error=str(exc),
            )
            X_legacy = features[:LEGACY_FEATURE_VECTOR_LENGTH].reshape(1, -1)
            mlp_proba = self._mlp.predict_proba(X_legacy)[0]
            xgb_proba = self._xgb.predict_proba(X_legacy)[0]

        # Average of both classifiers — take the positive-class probability
        automation_score = float((mlp_proba[1] + xgb_proba[1]) / 2.0)

        # Coordination score: derived ONLY from graph coordination evidence,
        # NOT from the automation model. The previous blend
        # (automation*0.6 + edge*0.4) double-counted automation, so a lone bot
        # with zero coordination edges still scored as "coordinated" — bot-ness
        # and coordination are orthogonal (a human troll farm coordinates; an
        # isolated bot does not).
        #
        # Two independent pieces of graph evidence, whichever is stronger:
        #   1. edge_ratio × edge_volume — the fraction of the account's edges
        #      that are amplification/synchronisation (repost + co_timing vs
        #      total), gated by a saturation on the *count* so a single edge
        #      can't max the score out.
        #   2. clique_score — 2-hop dense-cluster membership from graph-features.
        #
        # Feature indices (from features.py):
        #   [5] reply_edge_count      — organic, excluded from numerator
        #   [6] repost_edge_count     — amplification signal
        #   [7] co_timing_edge_count  — synchronisation signal
        #   [16] clique_score         — 0-1 dense-cluster membership
        coord_edges = features[6] + features[7]
        total_edges = features[5] + features[6] + features[7]
        edge_ratio = coord_edges / max(total_edges, 1.0)
        # Require ~5 coordination edges before the ratio is fully trusted.
        edge_volume = min(coord_edges / 5.0, 1.0)
        clique_score = min(max(float(features[16]), 0.0), 1.0)
        coordination_score = float(min(max(edge_ratio * edge_volume, clique_score), 1.0))

        logger.info(
            "scores_computed",
            automation_score=round(automation_score, 4),
            coordination_score=round(coordination_score, 4),
        )

        # Step 6: Update accounts table + append score snapshot (single transaction)
        await self._update_account_scores(
            pool, platform_author_id, platform, automation_score, coordination_score
        )

        # Step 7: Alert if thresholds exceeded
        if (
            automation_score >= AUTOMATION_ALERT_THRESHOLD
            or coordination_score >= COORDINATION_ALERT_THRESHOLD
        ):
            max_score = max(automation_score, coordination_score)
            severity = "high" if max_score >= HIGH_SEVERITY_THRESHOLD else "medium"
            await self._publish_alert(
                pool,
                platform_author_id,
                platform,
                automation_score,
                coordination_score,
                severity,
                msg.trace_id,
            )
            logger.info("alert_triggered", severity=severity)

        # Step 8: Trigger Tier 2 deep analysis for high coordination
        DEEP_ANALYSIS_THRESHOLD = 0.75
        if coordination_score >= DEEP_ANALYSIS_THRESHOLD:
            try:
                # The deep-analysis worker's DeepAnalysisRequest sets
                # extra='forbid' and only accepts trigger_type/entity_id/
                # campaign_id/platform/trace_id. Sending coordination_score/
                # automation_score/observation_id got the message rejected +
                # dead-lettered, so account-level deep analysis never actually
                # ran. Send only the allowed fields (the scores are already on
                # the account row the worker re-reads).
                deep_msg = {
                    "trigger_type": "high_coordination",
                    "entity_id": platform_author_id,
                    "platform": platform,
                    "trace_id": msg.trace_id,
                }
                await self._publish_to_exchange(
                    "analysis.deep",
                    f"{platform}.deep_analysis.account",
                    deep_msg,
                )
                logger.info("deep_analysis_triggered", coordination_score=coordination_score)
            except Exception as exc:
                logger.warning("deep_analysis_trigger_failed", error=str(exc))

        return True

    # ------------------------------------------------------------------
    # Database helpers
    # ------------------------------------------------------------------

    @staticmethod
    async def _get_author_info(
        pool: asyncpg.Pool, observation_id: str
    ) -> Optional[dict]:
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                SELECT platform_author_id, platform
                FROM observations
                WHERE observation_id = $1
                """,
                observation_id,
            )
        return dict(row) if row else None

    @staticmethod
    async def _update_account_scores(
        pool: asyncpg.Pool,
        platform_author_id: str,
        platform: str,
        automation_score: float,
        coordination_score: float,
    ) -> None:
        async with pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    """
                    UPDATE accounts
                    SET automation_score   = $3,
                        coordination_score = $4,
                        last_scored_at     = $5
                    WHERE platform_author_id = $1 AND platform = $2
                    """,
                    platform_author_id,
                    platform,
                    automation_score,
                    coordination_score,
                    datetime.now(timezone.utc),
                )
                await conn.execute(
                    """
                    INSERT INTO account_score_snapshots
                        (platform_author_id, automation_score, coordination_score)
                    VALUES ($1, $2, $3)
                    """,
                    platform_author_id,
                    automation_score,
                    coordination_score,
                )

    # ------------------------------------------------------------------
    # Alert publishing
    # ------------------------------------------------------------------

    async def _publish_alert(
        self,
        pool: asyncpg.Pool,
        platform_author_id: str,
        platform: str,
        automation_score: float,
        coordination_score: float,
        severity: str,
        trace_id: Optional[str],
    ) -> None:
        from dissipate_shared.models import AlertTriggerMessage

        # Resolve account entity_id
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT id FROM accounts WHERE platform_author_id = $1 AND platform = $2",
                platform_author_id,
                platform,
            )
        entity_id = str(row["id"]) if row else platform_author_id

        alert = AlertTriggerMessage(
            alert_type="score_update",
            entity_type="account",
            entity_id=entity_id,
            severity=severity,
            scores={
                "automation_score": automation_score,
                "coordination_score": coordination_score,
            },
            trace_id=trace_id,
        )

        if self._alerts_exchange:
            routing_key = f"alert.score.{severity}"
            await self._alerts_exchange.publish(
                aio_pika.Message(
                    body=alert.model_dump_json().encode(),
                    content_type="application/json",
                    delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                ),
                routing_key=routing_key,
            )

    async def _publish_to_exchange(
        self,
        exchange_name: str,
        routing_key: str,
        message: dict,
    ) -> None:
        """Publish a JSON message to a named exchange (lazily declared)."""
        if self._channel and not self._channel.is_closed:
            exchange = await self._channel.declare_exchange(
                exchange_name,
                aio_pika.ExchangeType.TOPIC,
                durable=True,
            )
            await exchange.publish(
                aio_pika.Message(
                    body=json.dumps(message).encode(),
                    content_type="application/json",
                    delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                ),
                routing_key=routing_key,
            )
