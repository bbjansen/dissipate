# SPDX-License-Identifier: AGPL-3.0-only
"""Edge extraction logic for the GraphFeatureWorker.

Given an observation row, extracts typed edges (replies_to, reposts, quotes,
co_timing, co_posts_url, co_posts_hashtag) and returns them as a list of
edge dicts ready for DB upsert.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import asyncpg

from . import queries


async def extract_edges(
    pool: asyncpg.Pool,
    obs: dict[str, Any],
    co_timing_window_s: int = 30,
    co_url_window_s: int = 3600,
    co_hashtag_window_s: int = 3600,
) -> list[dict[str, Any]]:
    """Extract all typed edges for a single observation.

    Returns a list of edge dicts with keys:
        source, target, platform, edge_type, weight, window_start, window_end
    """
    edges: list[dict[str, Any]] = []
    author = obs["platform_author_id"]
    platform = obs["platform"]
    observed_at: datetime = obs["observed_at"]

    async with pool.acquire() as conn:
        # --- Direct interaction edges ---

        if obs.get("reply_to_id"):
            target_author = await _resolve_author(
                conn, queries.FETCH_REPLY_TARGET_AUTHOR, obs["reply_to_id"], platform
            )
            if target_author and target_author != author:
                edges.append(
                    _make_edge(author, target_author, platform, "replies_to", observed_at)
                )

        if obs.get("repost_of_id"):
            target_author = await _resolve_author(
                conn, queries.FETCH_REPOST_SOURCE_AUTHOR, obs["repost_of_id"], platform
            )
            if target_author and target_author != author:
                edges.append(
                    _make_edge(author, target_author, platform, "reposts", observed_at)
                )

        cascade_depth = obs.get("cascade_depth") or 0
        cascade_root_id = obs.get("cascade_root_id")
        if cascade_depth > 0 and cascade_root_id:
            row = await conn.fetchrow(queries.FETCH_CASCADE_ROOT_AUTHOR, cascade_root_id)
            if row and row["platform_author_id"] != author:
                edges.append(
                    _make_edge(
                        author,
                        row["platform_author_id"],
                        platform,
                        "quotes",
                        observed_at,
                    )
                )

        # --- Co-occurrence edges ---

        co_timing_delta = timedelta(seconds=co_timing_window_s)
        co_timing_authors = await conn.fetch(
            queries.FETCH_CO_TIMING,
            platform,
            observed_at - co_timing_delta,
            observed_at + co_timing_delta,
            author,
        )
        for row in co_timing_authors:
            edges.append(
                _make_edge(
                    author,
                    row["platform_author_id"],
                    platform,
                    "co_timing",
                    observed_at,
                    window_seconds=co_timing_window_s,
                )
            )

        urls = obs.get("urls") or []
        if urls:
            co_url_delta = timedelta(seconds=co_url_window_s)
            co_url_authors = await conn.fetch(
                queries.FETCH_CO_URL,
                platform,
                observed_at - co_url_delta,
                observed_at + co_url_delta,
                author,
                urls,
            )
            for row in co_url_authors:
                edges.append(
                    _make_edge(
                        author,
                        row["platform_author_id"],
                        platform,
                        "co_posts_url",
                        observed_at,
                        window_seconds=co_url_window_s,
                    )
                )

        hashtags = obs.get("hashtags") or []
        if hashtags:
            co_hashtag_delta = timedelta(seconds=co_hashtag_window_s)
            co_hashtag_authors = await conn.fetch(
                queries.FETCH_CO_HASHTAG,
                platform,
                observed_at - co_hashtag_delta,
                observed_at + co_hashtag_delta,
                author,
                hashtags,
            )
            for row in co_hashtag_authors:
                edges.append(
                    _make_edge(
                        author,
                        row["platform_author_id"],
                        platform,
                        "co_posts_hashtag",
                        observed_at,
                        window_seconds=co_hashtag_window_s,
                    )
                )

    return edges


async def _resolve_author(
    conn: asyncpg.Connection,
    query: str,
    post_id: str,
    platform: str,
) -> str | None:
    row = await conn.fetchrow(query, post_id, platform)
    return row["platform_author_id"] if row else None


def _make_edge(
    source: str,
    target: str,
    platform: str,
    edge_type: str,
    observed_at: datetime,
    window_seconds: int = 0,
) -> dict[str, Any]:
    if window_seconds > 0:
        window_start = observed_at - timedelta(seconds=window_seconds)
        window_end = observed_at + timedelta(seconds=window_seconds)
    else:
        window_start = observed_at
        window_end = observed_at
    return {
        "source": source,
        "target": target,
        "platform": platform,
        "edge_type": edge_type,
        "weight": 1.0,
        "window_start": window_start,
        "window_end": window_end,
    }
