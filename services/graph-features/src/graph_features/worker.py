# SPDX-License-Identifier: AGPL-3.0-only
"""GraphFeatureWorker — extracts typed edges and local graph metrics.

Consumes from q.feature.graph, processes observations whose analysis_stages
include 'graph_edges', extracts edges, computes local metrics, upserts edges
into the edges table.  The base class handles FeatureCompletedEvent publishing.
"""
from __future__ import annotations

import asyncpg
import structlog

from shared.base_worker import BaseWorker
from shared.config import (
    get_co_hashtag_window_seconds,
    get_co_timing_window_seconds,
    get_co_url_window_seconds,
    get_prefetch_count,
)
from shared.events import AnalysisReadyMessage

from .edges import extract_edges
from .metrics import compute_local_metrics
from .queries import FETCH_OBSERVATION, UPSERT_EDGE
from .batch_analysis import run_batch_analysis, ensure_graph_metric_columns, BATCH_INTERVAL

logger = structlog.get_logger()


class GraphFeatureWorker(BaseWorker):

    def __init__(self) -> None:
        super().__init__()
        self._processed_since_batch = 0
        self._batch_columns_ensured = False

    @property
    def worker_name(self) -> str:
        return "graph"

    @property
    def queue_name(self) -> str:
        return "q.feature.graph"

    @property
    def prefetch_count(self) -> int:
        return get_prefetch_count()

    @property
    def stage_name(self) -> str:
        return "graph_edges"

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
            obs = await conn.fetchrow(FETCH_OBSERVATION, msg.observation_id)

        if not obs:
            log.warning("observation_not_found")
            return False

        obs_dict = dict(obs)

        edges = await extract_edges(
            pool,
            obs_dict,
            co_timing_window_s=get_co_timing_window_seconds(),
            co_url_window_s=get_co_url_window_seconds(),
            co_hashtag_window_s=get_co_hashtag_window_seconds(),
        )

        if not edges:
            log.info("no_edges_extracted")
            return True

        metrics = compute_local_metrics(obs_dict["platform_author_id"], edges)
        log.info(
            "metrics_computed",
            edge_count=len(edges),
            degree_centrality=metrics["degree_centrality"],
            clustering=metrics["clustering_coefficient"],
            density=metrics["local_density"],
        )

        async with pool.acquire() as conn:
            async with conn.transaction():
                for edge in edges:
                    await conn.execute(
                        UPSERT_EDGE,
                        edge["source"],
                        edge["target"],
                        edge["platform"],
                        edge["edge_type"],
                        edge["weight"],
                        edge["window_start"],
                        edge["window_end"],
                    )

        log.info("edges_upserted", count=len(edges))

        # Periodic batch analysis — run graph-wide metrics every N observations
        self._processed_since_batch += 1
        if self._processed_since_batch >= BATCH_INTERVAL:
            self._processed_since_batch = 0
            try:
                if not self._batch_columns_ensured:
                    await ensure_graph_metric_columns(pool)
                    self._batch_columns_ensured = True
                await run_batch_analysis(pool)
            except Exception as exc:
                log.warning("batch_analysis_failed", error=str(exc))

        return True
