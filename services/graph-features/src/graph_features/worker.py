# SPDX-License-Identifier: AGPL-3.0-only
"""GraphFeatureWorker — extracts typed edges and local graph metrics.

Consumes from q.feature.graph, processes observations whose analysis_stages
include 'graph_edges', extracts edges, computes local metrics, upserts edges
into the edges table.  The base class handles FeatureCompletedEvent publishing.
"""
from __future__ import annotations

import asyncio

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
from .queries import FETCH_OBSERVATION, UPSERT_EDGE, upsert_edges_batch
from .batch_analysis import run_batch_analysis, BATCH_INTERVAL, BATCH_INTERVAL_S

logger = structlog.get_logger()


class GraphFeatureWorker(BaseWorker):

    def __init__(self) -> None:
        super().__init__()
        self._processed_since_batch = 0
        self._batch_task: asyncio.Task | None = None

    async def _post_connect(self) -> None:
        """Spawn the wall-clock batch loop once the pool is ready.

        The per-message counter (BATCH_INTERVAL) only advances under sustained
        ingest and resets on restart, so entity metrics drift stale when ingest
        is idle. This time-based loop refreshes them on a fixed cadence
        regardless of message flow.
        """
        self._batch_task = asyncio.create_task(self._periodic_batch_loop())

    async def _periodic_batch_loop(self) -> None:
        log = logger.bind(worker=self.worker_name)
        while not self._shutdown_event.is_set():
            # Wait first so we don't double-run right after a message-triggered
            # batch during startup; wake early if shutdown is requested.
            try:
                await asyncio.wait_for(
                    self._shutdown_event.wait(), timeout=BATCH_INTERVAL_S,
                )
                break  # shutdown requested
            except asyncio.TimeoutError:
                pass

            if self._pool is None:
                continue
            try:
                results = await run_batch_analysis(self._pool)
                log.info("periodic_batch_analysis_ran", **{
                    k: v for k, v in results.items()
                    if isinstance(v, (int, float))
                })
            except Exception as exc:
                log.warning("periodic_batch_analysis_failed", error=str(exc))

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
                await upsert_edges_batch(conn, edges)

        log.info("edges_upserted", count=len(edges))

        # Periodic batch analysis — run graph-wide metrics every N observations
        self._processed_since_batch += 1
        if self._processed_since_batch >= BATCH_INTERVAL:
            self._processed_since_batch = 0
            try:
                await run_batch_analysis(pool)
            except Exception as exc:
                log.warning("batch_analysis_failed", error=str(exc))

        return True
