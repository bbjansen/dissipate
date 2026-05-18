# SPDX-License-Identifier: AGPL-3.0-only
"""Unit tests for GraphFeatureWorker edge extraction and metrics logic.

Uses synthetic observation data — no database or RabbitMQ required.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest

from graph_features.edges import extract_edges, _make_edge
from graph_features.metrics import compute_local_metrics


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _ts(offset_seconds: int = 0) -> datetime:
    """Return a UTC timestamp offset from a fixed base."""
    base = datetime(2026, 5, 18, 12, 0, 0, tzinfo=timezone.utc)
    return base + timedelta(seconds=offset_seconds)


def _obs(
    author: str = "author-A",
    platform: str = "x_twitter",
    reply_to_id: str | None = None,
    repost_of_id: str | None = None,
    cascade_depth: int = 0,
    cascade_root_id: str | None = None,
    hashtags: list[str] | None = None,
    urls: list[str] | None = None,
    observed_at: datetime | None = None,
) -> dict[str, Any]:
    return {
        "observation_id": "obs-1",
        "platform": platform,
        "platform_author_id": author,
        "platform_post_id": "post-1",
        "observed_at": observed_at or _ts(),
        "obs_type": "post",
        "reply_to_id": reply_to_id,
        "repost_of_id": repost_of_id,
        "cascade_depth": cascade_depth,
        "cascade_root_id": cascade_root_id,
        "hashtags": hashtags or [],
        "urls": urls or [],
    }


class FakeConnection:
    """Mimics an asyncpg connection with predetermined query results."""

    def __init__(self, rows_by_query: dict[str, list[dict] | dict | None] | None = None) -> None:
        self._rows = rows_by_query or {}
        self._call_log: list[tuple[str, tuple]] = []

    async def fetchrow(self, query: str, *args: Any) -> dict | None:
        self._call_log.append((query, args))
        result = self._rows.get(query)
        if isinstance(result, list):
            return result[0] if result else None
        return result

    async def fetch(self, query: str, *args: Any) -> list[dict]:
        self._call_log.append((query, args))
        result = self._rows.get(query)
        if result is None:
            return []
        if isinstance(result, list):
            return result
        return [result]

    async def execute(self, query: str, *args: Any) -> None:
        self._call_log.append((query, args))

    def transaction(self) -> Any:
        return _FakeTransaction()


class _FakeTransaction:
    async def __aenter__(self) -> None:
        return None

    async def __aexit__(self, *args: Any) -> None:
        pass


class FakePool:
    """Mimics an asyncpg pool returning a fake connection."""

    def __init__(self, conn: FakeConnection) -> None:
        self._conn = conn

    def acquire(self) -> _FakeAcquire:
        return _FakeAcquire(self._conn)


class _FakeAcquire:
    def __init__(self, conn: FakeConnection) -> None:
        self._conn = conn

    async def __aenter__(self) -> FakeConnection:
        return self._conn

    async def __aexit__(self, *args: Any) -> None:
        pass


# ---------------------------------------------------------------------------
# _make_edge tests
# ---------------------------------------------------------------------------

class TestMakeEdge:

    def test_direct_edge_has_equal_window(self) -> None:
        edge = _make_edge("a", "b", "x_twitter", "replies_to", _ts())
        assert edge["window_start"] == edge["window_end"]
        assert edge["source"] == "a"
        assert edge["target"] == "b"

    def test_co_occurrence_edge_has_symmetric_window(self) -> None:
        ts = _ts()
        edge = _make_edge("a", "b", "x_twitter", "co_timing", ts, window_seconds=30)
        assert edge["window_start"] == ts - timedelta(seconds=30)
        assert edge["window_end"] == ts + timedelta(seconds=30)


# ---------------------------------------------------------------------------
# extract_edges tests
# ---------------------------------------------------------------------------

class TestExtractEdges:

    @pytest.mark.asyncio
    async def test_reply_edge_extracted(self) -> None:
        from graph_features.queries import FETCH_REPLY_TARGET_AUTHOR, FETCH_CO_TIMING

        conn = FakeConnection({
            FETCH_REPLY_TARGET_AUTHOR: {"platform_author_id": "author-B"},
            FETCH_CO_TIMING: [],
        })
        pool = FakePool(conn)

        obs = _obs(reply_to_id="target-post-1")
        edges = await extract_edges(pool, obs, co_timing_window_s=30)

        reply_edges = [e for e in edges if e["edge_type"] == "replies_to"]
        assert len(reply_edges) == 1
        assert reply_edges[0]["source"] == "author-A"
        assert reply_edges[0]["target"] == "author-B"

    @pytest.mark.asyncio
    async def test_repost_edge_extracted(self) -> None:
        from graph_features.queries import FETCH_REPOST_SOURCE_AUTHOR, FETCH_CO_TIMING

        conn = FakeConnection({
            FETCH_REPOST_SOURCE_AUTHOR: {"platform_author_id": "author-C"},
            FETCH_CO_TIMING: [],
        })
        pool = FakePool(conn)

        obs = _obs(repost_of_id="original-post-1")
        edges = await extract_edges(pool, obs, co_timing_window_s=30)

        repost_edges = [e for e in edges if e["edge_type"] == "reposts"]
        assert len(repost_edges) == 1
        assert repost_edges[0]["target"] == "author-C"

    @pytest.mark.asyncio
    async def test_quote_edge_from_cascade(self) -> None:
        from graph_features.queries import FETCH_CASCADE_ROOT_AUTHOR, FETCH_CO_TIMING

        conn = FakeConnection({
            FETCH_CASCADE_ROOT_AUTHOR: {"platform_author_id": "root-author"},
            FETCH_CO_TIMING: [],
        })
        pool = FakePool(conn)

        obs = _obs(cascade_depth=2, cascade_root_id="root-obs-id")
        edges = await extract_edges(pool, obs, co_timing_window_s=30)

        quote_edges = [e for e in edges if e["edge_type"] == "quotes"]
        assert len(quote_edges) == 1
        assert quote_edges[0]["target"] == "root-author"

    @pytest.mark.asyncio
    async def test_no_self_loops(self) -> None:
        """Edges should not be created from an author to themselves."""
        from graph_features.queries import FETCH_REPLY_TARGET_AUTHOR, FETCH_CO_TIMING

        conn = FakeConnection({
            FETCH_REPLY_TARGET_AUTHOR: {"platform_author_id": "author-A"},
            FETCH_CO_TIMING: [],
        })
        pool = FakePool(conn)

        obs = _obs(reply_to_id="self-reply")
        edges = await extract_edges(pool, obs, co_timing_window_s=30)

        assert len(edges) == 0

    @pytest.mark.asyncio
    async def test_co_timing_edges(self) -> None:
        from graph_features.queries import FETCH_CO_TIMING

        conn = FakeConnection({
            FETCH_CO_TIMING: [
                {"platform_author_id": "peer-1"},
                {"platform_author_id": "peer-2"},
            ],
        })
        pool = FakePool(conn)

        obs = _obs()
        edges = await extract_edges(pool, obs, co_timing_window_s=30)

        co_timing = [e for e in edges if e["edge_type"] == "co_timing"]
        assert len(co_timing) == 2
        assert {e["target"] for e in co_timing} == {"peer-1", "peer-2"}

    @pytest.mark.asyncio
    async def test_co_url_edges(self) -> None:
        from graph_features.queries import FETCH_CO_TIMING, FETCH_CO_URL

        conn = FakeConnection({
            FETCH_CO_TIMING: [],
            FETCH_CO_URL: [
                {"platform_author_id": "url-peer-1"},
            ],
        })
        pool = FakePool(conn)

        obs = _obs(urls=["https://example.com/article"])
        edges = await extract_edges(pool, obs, co_timing_window_s=30, co_url_window_s=3600)

        url_edges = [e for e in edges if e["edge_type"] == "co_posts_url"]
        assert len(url_edges) == 1
        assert url_edges[0]["target"] == "url-peer-1"

    @pytest.mark.asyncio
    async def test_co_hashtag_edges(self) -> None:
        from graph_features.queries import FETCH_CO_TIMING, FETCH_CO_HASHTAG

        conn = FakeConnection({
            FETCH_CO_TIMING: [],
            FETCH_CO_HASHTAG: [
                {"platform_author_id": "hashtag-peer-1"},
                {"platform_author_id": "hashtag-peer-2"},
            ],
        })
        pool = FakePool(conn)

        obs = _obs(hashtags=["#disinfo", "#misinfo"])
        edges = await extract_edges(
            pool, obs, co_timing_window_s=30, co_hashtag_window_s=3600,
        )

        ht_edges = [e for e in edges if e["edge_type"] == "co_posts_hashtag"]
        assert len(ht_edges) == 2

    @pytest.mark.asyncio
    async def test_empty_observation_no_edges(self) -> None:
        """Observation with no interactions and no co-occurrence peers produces no edges."""
        from graph_features.queries import FETCH_CO_TIMING

        conn = FakeConnection({
            FETCH_CO_TIMING: [],
        })
        pool = FakePool(conn)

        obs = _obs()
        edges = await extract_edges(pool, obs, co_timing_window_s=30)
        assert edges == []


# ---------------------------------------------------------------------------
# compute_local_metrics tests
# ---------------------------------------------------------------------------

class TestComputeLocalMetrics:

    def test_empty_edges(self) -> None:
        metrics = compute_local_metrics("A", [])
        assert metrics["degree_centrality"] == 0.0
        assert metrics["clustering_coefficient"] == 0.0
        assert metrics["local_density"] == 0.0

    def test_star_topology(self) -> None:
        """Hub A connected to B, C, D — no inter-spoke edges."""
        edges = [
            {"source": "A", "target": "B"},
            {"source": "A", "target": "C"},
            {"source": "A", "target": "D"},
        ]
        metrics = compute_local_metrics("A", edges)
        assert metrics["degree_centrality"] == 1.0
        assert metrics["clustering_coefficient"] == 0.0

    def test_fully_connected_triangle(self) -> None:
        edges = [
            {"source": "A", "target": "B"},
            {"source": "A", "target": "C"},
            {"source": "B", "target": "C"},
        ]
        metrics = compute_local_metrics("A", edges)
        assert metrics["clustering_coefficient"] == 1.0
        assert metrics["local_density"] == 1.0

    def test_author_not_in_graph(self) -> None:
        edges = [
            {"source": "X", "target": "Y"},
        ]
        metrics = compute_local_metrics("A", edges)
        assert metrics["degree_centrality"] == 0.0

    def test_single_edge(self) -> None:
        edges = [
            {"source": "A", "target": "B"},
        ]
        metrics = compute_local_metrics("A", edges)
        assert metrics["degree_centrality"] == 1.0
        assert metrics["local_density"] == 1.0
