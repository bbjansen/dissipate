# SPDX-License-Identifier: AGPL-3.0-only
"""Ingest-time semantic coordination edges (co_posts_text).

Embeddings are stored DP-noised at rest, which destroys cosine similarity — so
neighbour search cannot run against the durable vectors. Instead we derive
coordination edges HERE, at ingest, while the CLEAN embedding is still in
memory, comparing it against a short-lived ephemeral cache of other recent clean
embeddings (Redis, TTL = the coordination window). Only the derived edges are
persisted; the clean vectors live transiently in Redis and are never written to
durable storage — the same privacy stance as text_excerpt.
"""
from __future__ import annotations

import json
import math
import os
from datetime import datetime, timezone

import asyncpg
import structlog

log = structlog.get_logger()

_RECENT_KEY = "simemb:recent"

SIM_THRESHOLD = float(os.environ.get("EMBED_SIM_THRESHOLD", "0.85"))
SIM_WINDOW_S = int(os.environ.get("EMBED_SIM_WINDOW_S", str(7 * 86400)))  # 7 days
SIM_MAX_RECENT = int(os.environ.get("EMBED_SIM_MAX_RECENT", "2000"))
SIM_MAX_EDGES_PER_OBS = int(os.environ.get("EMBED_SIM_MAX_EDGES_PER_OBS", "50"))

_INSERT_EDGE_SQL = """
INSERT INTO edges (
    source_platform_author_id, target_platform_author_id,
    platform, edge_type, weight, window_start, window_end
) VALUES ($1, $2, $3::platform_type, 'co_posts_text'::edge_type, $4, $5, $6)
ON CONFLICT DO NOTHING
"""


def _cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = na = nb = 0.0
    for x, y in zip(a, b):
        dot += x * y
        na += x * x
        nb += y * y
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (math.sqrt(na) * math.sqrt(nb))


async def compute_similarity_edges(
    pool: asyncpg.Pool,
    redis,
    *,
    observation_id: str,
    platform_author_id: str,
    platform,
    observed_at: datetime,
    embedding: list[float],
) -> int:
    """Emit co_posts_text edges vs recent clean embeddings; refresh the cache.

    Returns the number of edges written. Never raises — a cache/DB failure only
    means this observation contributes no similarity edges.
    """
    if redis is None or not embedding or not platform_author_id or platform is None:
        return 0

    if isinstance(observed_at, datetime):
        now_epoch = observed_at.timestamp()
    else:
        observed_at = datetime.now(timezone.utc)
        now_epoch = observed_at.timestamp()
    cutoff = now_epoch - SIM_WINDOW_S
    platform_str = str(platform)

    # Drop expired entries, then read the recent window (most-recent SIM_MAX_RECENT).
    try:
        await redis.zremrangebyscore(_RECENT_KEY, "-inf", cutoff)
        recent = await redis.zrange(_RECENT_KEY, -SIM_MAX_RECENT, -1)
    except Exception as exc:
        log.warning("simedge_cache_read_failed", error=str(exc))
        recent = []

    edges: list[tuple] = []
    for raw in recent:
        try:
            other = json.loads(raw)
        except (TypeError, ValueError):
            continue
        if other.get("a") == platform_author_id:  # same author — not coordination
            continue
        if other.get("p") != platform_str:  # cross-platform posts are not co_posts_text
            continue
        sim = _cosine(embedding, other.get("e", []))
        if sim >= SIM_THRESHOLD:
            other_ts = datetime.fromtimestamp(float(other.get("t", now_epoch)), tz=timezone.utc)
            w_start, w_end = sorted((observed_at, other_ts))
            edges.append(
                (platform_author_id, other["a"], platform_str, float(sim), w_start, w_end)
            )
            if len(edges) >= SIM_MAX_EDGES_PER_OBS:
                break

    written = 0
    if edges:
        try:
            async with pool.acquire() as conn:
                await conn.executemany(_INSERT_EDGE_SQL, edges)
            written = len(edges)
        except Exception as exc:
            log.warning("simedge_insert_failed", error=str(exc))

    # Add this observation's clean embedding to the ephemeral cache (transient).
    try:
        member = json.dumps(
            {
                "o": observation_id,
                "a": platform_author_id,
                "p": platform_str,
                "t": now_epoch,
                "e": [round(x, 5) for x in embedding],
            }
        )
        await redis.zadd(_RECENT_KEY, {member: now_epoch})
        # Bound the cache size and (re)set the TTL so it self-expires when idle.
        await redis.zremrangebyrank(_RECENT_KEY, 0, -(SIM_MAX_RECENT + 1))
        await redis.expire(_RECENT_KEY, SIM_WINDOW_S)
    except Exception as exc:
        log.warning("simedge_cache_write_failed", error=str(exc))

    if written:
        log.info("similarity_edges_written", count=written, observation_id=observation_id)
    return written
