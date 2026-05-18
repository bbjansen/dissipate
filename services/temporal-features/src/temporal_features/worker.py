# SPDX-License-Identifier: AGPL-3.0-only
"""TemporalFeatureWorker — computes temporal posting features.

Consumes from q.feature.temporal, processes observations whose
analysis_stages include 'temporal', computes entropy / z-score /
burst detection, and updates the accounts table.
The base class handles FeatureCompletedEvent publishing.
"""
from __future__ import annotations

from datetime import datetime

import asyncpg
import structlog

from shared.base_worker import BaseWorker
from shared.config import (
    get_burst_threshold_count,
    get_burst_window_seconds,
    get_prefetch_count,
    get_temporal_history_limit,
)
from shared.events import AnalysisReadyMessage

from .analysis import (
    compute_avg_interval,
    compute_interval_entropy,
    compute_interval_zscore,
    compute_intervals,
    compute_posting_regularity,
    detect_bursts,
)
from .queries import (
    FETCH_OBSERVATION_AUTHOR,
    FETCH_POSTING_TIMESTAMPS,
    UPDATE_ACCOUNT_TEMPORAL,
)

logger = structlog.get_logger()


class TemporalFeatureWorker(BaseWorker):

    @property
    def worker_name(self) -> str:
        return "temporal"

    @property
    def queue_name(self) -> str:
        return "q.feature.temporal"

    @property
    def prefetch_count(self) -> int:
        return get_prefetch_count()

    @property
    def stage_name(self) -> str:
        return "temporal"

    async def process(
        self,
        msg: AnalysisReadyMessage,
        pool: asyncpg.Pool,
    ) -> bool:
        log = logger.bind(
            observation_id=msg.observation_id,
            platform=msg.platform,
            trace_id=msg.trace_id,
        )

        async with pool.acquire() as conn:
            obs = await conn.fetchrow(FETCH_OBSERVATION_AUTHOR, msg.observation_id)

        if not obs:
            log.warning("observation_not_found")
            return False

        author_id = obs["platform_author_id"]
        platform = obs["platform"]
        current_observed_at: datetime = obs["observed_at"]

        history_limit = get_temporal_history_limit()

        async with pool.acquire() as conn:
            rows = await conn.fetch(
                FETCH_POSTING_TIMESTAMPS,
                author_id,
                platform,
                history_limit,
            )

        if not rows:
            log.info("no_posting_history")
            return True

        timestamps = sorted(row["observed_at"] for row in rows)

        intervals = compute_intervals(timestamps)

        if not intervals:
            log.info("insufficient_history", count=len(timestamps))
            return True

        ent = compute_interval_entropy(intervals)
        regularity = compute_posting_regularity(intervals)
        avg_interval = compute_avg_interval(intervals)

        current_interval = (
            (current_observed_at - timestamps[-1]).total_seconds()
            if current_observed_at > timestamps[-1]
            else intervals[-1]
        )
        zscore = compute_interval_zscore(current_interval, intervals)

        burst_score = detect_bursts(
            timestamps,
            burst_count=get_burst_threshold_count(),
            burst_window_s=get_burst_window_seconds(),
        )

        log.info(
            "temporal_features_computed",
            author_id=author_id,
            entropy=round(ent, 4),
            regularity=regularity,
            avg_interval_s=avg_interval,
            zscore=round(zscore, 4),
            burst_score=burst_score,
            history_count=len(timestamps),
        )

        async with pool.acquire() as conn:
            await conn.execute(
                UPDATE_ACCOUNT_TEMPORAL,
                author_id,
                regularity,
                avg_interval,
                burst_score,
                current_observed_at,
            )

        log.info("account_updated", author_id=author_id)
        return True
