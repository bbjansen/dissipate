# SPDX-License-Identifier: AGPL-3.0-only
"""Cross-platform identity resolution.

Matches accounts across platforms by comparing pseudonymized handle patterns
and behavioral fingerprints. Does NOT use raw handles (privacy).

Uses: posting entropy similarity, hashtag overlap, temporal pattern correlation.
"""
from __future__ import annotations

import uuid

import asyncpg
import structlog

log = structlog.get_logger()


async def find_cross_platform_candidates(
    pool: asyncpg.Pool,
    min_similarity: float = 0.85,
    max_candidates: int = 100,
) -> list[dict]:
    """Find account pairs across different platforms with similar behavior.

    Uses behavioral fingerprinting (posting entropy, hashtag overlap, temporal
    patterns) instead of raw identifiers for privacy.
    """
    async with pool.acquire() as conn:
        # Find accounts with similar posting entropy + activity patterns across platforms
        candidates = await conn.fetch("""
            WITH account_features AS (
                SELECT a.platform_author_id,
                       a.platform,
                       a.posting_entropy,
                       a.hashtag_entropy,
                       a.posting_regularity,
                       a.observation_count
                FROM accounts a
                WHERE a.observation_count >= 10
                  AND a.posting_entropy > 0
            )
            SELECT a1.platform_author_id as account_a,
                   a1.platform as platform_a,
                   a2.platform_author_id as account_b,
                   a2.platform as platform_b,
                   ABS(a1.posting_entropy - a2.posting_entropy) as entropy_diff,
                   ABS(a1.hashtag_entropy - a2.hashtag_entropy) as hashtag_diff,
                   ABS(a1.posting_regularity - a2.posting_regularity) as regularity_diff
            FROM account_features a1
            JOIN account_features a2
                ON a1.platform != a2.platform
                AND a1.platform_author_id < a2.platform_author_id
            WHERE ABS(a1.posting_entropy - a2.posting_entropy) < 0.5
              AND ABS(a1.posting_regularity - a2.posting_regularity) < 0.2
            ORDER BY ABS(a1.posting_entropy - a2.posting_entropy)
                     + ABS(a1.posting_regularity - a2.posting_regularity)
            LIMIT $1
        """, max_candidates)

        results = []
        for row in candidates:
            similarity = 1.0 - (
                row["entropy_diff"] + row["hashtag_diff"] + row["regularity_diff"]
            ) / 3
            if similarity >= min_similarity:
                results.append({
                    "account_a": row["account_a"],
                    "platform_a": row["platform_a"],
                    "account_b": row["account_b"],
                    "platform_b": row["platform_b"],
                    "similarity": round(similarity, 4),
                })

        return results


async def update_identity_clusters(pool: asyncpg.Pool) -> int:
    """Assign identity_cluster_id to accounts that are likely the same person.

    Uses Union-Find on candidate pairs above the similarity threshold.
    """
    candidates = await find_cross_platform_candidates(pool)

    if not candidates:
        return 0

    # Union-Find
    parent: dict[str, str] = {}

    def find(x: str) -> str:
        if x not in parent:
            parent[x] = x
        if parent[x] != x:
            parent[x] = find(parent[x])
        return parent[x]

    def union(x: str, y: str) -> None:
        px, py = find(x), find(y)
        if px != py:
            parent[px] = py

    for cand in candidates:
        union(cand["account_a"], cand["account_b"])

    # Group accounts by cluster
    clusters: dict[str, list[str]] = {}
    for account_id in parent:
        root = find(account_id)
        clusters.setdefault(root, []).append(account_id)

    # Only keep clusters with 2+ members
    multi_clusters = {k: v for k, v in clusters.items() if len(v) >= 2}

    if not multi_clusters:
        return 0

    # Update identity_cluster_id
    updated = 0
    async with pool.acquire() as conn:
        for members in multi_clusters.values():
            cluster_id = str(uuid.uuid4())
            for member_id in members:
                try:
                    await conn.execute("""
                        UPDATE accounts SET identity_cluster_id = $2
                        WHERE platform_author_id = $1
                    """, member_id, cluster_id)
                    updated += 1
                except Exception as exc:
                    if (
                        "identity_cluster_id" in str(exc)
                        and "does not exist" in str(exc)
                    ):
                        log.warning("identity_cluster_id_column_missing")
                        return 0
                    log.debug("identity_update_failed", error=str(exc))

    log.info(
        "identity_clusters_updated",
        clusters=len(multi_clusters),
        accounts=updated,
    )
    return updated
