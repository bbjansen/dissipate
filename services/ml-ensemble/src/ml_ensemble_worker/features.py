# SPDX-License-Identifier: AGPL-3.0-only
"""Feature vector assembly for the ML ensemble per spec section 2.8."""
from __future__ import annotations

from typing import Optional

import asyncpg
import numpy as np
import structlog

log = structlog.get_logger()


async def assemble_feature_vector(
    pool: asyncpg.Pool,
    platform_author_id: str,
    platform: str,
) -> Optional[np.ndarray]:
    """Build the 18-element feature vector for a given account.

    Feature order (must match model training):
        [0]  posting_regularity
        [1]  avg_post_interval_s
        [2]  burst_score
        [3]  follower_following_ratio
        [4]  account_age_days
        [5]  reply_edge_count
        [6]  repost_edge_count
        [7]  co_timing_edge_count
        [8]  avg_cascade_depth
        [9]  avg_likes
        [10] avg_reposts
        [11] text_length_avg
        [12] has_media_ratio
        [13] pagerank
        [14] eigenvector_centrality
        [15] posting_entropy
        [16] clique_score
        [17] degree_centrality
    """
    async with pool.acquire() as conn:
        row = await conn.fetchrow("""
            WITH edge_stats AS (
                SELECT
                    COUNT(*) FILTER (WHERE edge_type = 'replies_to'
                                     AND source_platform_author_id = $1)
                        AS reply_edges,
                    COUNT(*) FILTER (WHERE edge_type = 'reposts'
                                     AND source_platform_author_id = $1)
                        AS repost_edges,
                    COUNT(*) FILTER (WHERE edge_type = 'co_timing'
                                     AND (source_platform_author_id = $1
                                          OR target_platform_author_id = $1))
                        AS co_timing_edges
                FROM edges
                WHERE (source_platform_author_id = $1
                       OR target_platform_author_id = $1)
                  AND created_at > NOW() - INTERVAL '30 days'
            ),
            obs_stats AS (
                SELECT
                    AVG(cascade_depth)                              AS avg_cascade_depth,
                    AVG(likes)                                      AS avg_likes,
                    AVG(reposts)                                    AS avg_reposts,
                    AVG(text_length)                                AS text_length_avg,
                    AVG(CASE WHEN has_media THEN 1.0 ELSE 0.0 END) AS has_media_ratio
                FROM observations
                WHERE platform_author_id = $1
                  AND platform = $2
                  AND observed_at > NOW() - INTERVAL '30 days'
                  AND deleted_at IS NULL
            ),
            ff_ratio AS (
                SELECT cu.x_followers_count::float
                       / GREATEST(cu.x_following_count::float, 1.0)
                       AS follower_following_ratio
                FROM community_users cu
                WHERE cu.x_user_id = $1
                LIMIT 1
            )
            SELECT
                COALESCE(a.posting_regularity, 0)                              AS posting_regularity,
                COALESCE(a.avg_post_interval_s, 0)                             AS avg_interval,
                COALESCE(a.burst_score, 0)                                     AS burst_score,
                COALESCE(EXTRACT(EPOCH FROM NOW() - a.first_seen_at) / 86400.0, 0) AS account_age_days,
                COALESCE(a.pagerank, 0)                                        AS pagerank,
                COALESCE(a.eigenvector_centrality, 0)                          AS eigenvector_centrality,
                COALESCE(a.posting_entropy, 0)                                 AS posting_entropy,
                COALESCE(a.clique_score, 0)                                    AS clique_score,
                COALESCE(a.degree_centrality, 0)                               AS degree_centrality,
                COALESCE(e.reply_edges, 0)                                     AS reply_edges,
                COALESCE(e.repost_edges, 0)                                    AS repost_edges,
                COALESCE(e.co_timing_edges, 0)                                 AS co_timing_edges,
                COALESCE(o.avg_cascade_depth, 0)                               AS avg_cascade_depth,
                COALESCE(o.avg_likes, 0)                                       AS avg_likes,
                COALESCE(o.avg_reposts, 0)                                     AS avg_reposts,
                COALESCE(o.text_length_avg, 0)                                 AS text_length_avg,
                COALESCE(o.has_media_ratio, 0)                                 AS has_media_ratio,
                COALESCE(ff.follower_following_ratio, 0)                       AS follower_following_ratio
            FROM accounts a
            CROSS JOIN edge_stats e
            CROSS JOIN obs_stats o
            LEFT JOIN ff_ratio ff ON TRUE
            WHERE a.platform_author_id = $1 AND a.platform = $2
        """, platform_author_id, platform)

    if not row:
        log.warning(
            "account_not_found",
            platform_author_id=platform_author_id,
            platform=platform,
        )
        return None

    # Assemble in spec order (18 features)
    full_vector = np.array(
        [
            float(row["posting_regularity"]),       # [0]
            float(row["avg_interval"]),             # [1]
            float(row["burst_score"]),              # [2]
            float(row["follower_following_ratio"]),  # [3]
            float(row["account_age_days"]),         # [4]
            float(row["reply_edges"]),              # [5]
            float(row["repost_edges"]),             # [6]
            float(row["co_timing_edges"]),          # [7]
            float(row["avg_cascade_depth"]),        # [8]
            float(row["avg_likes"]),                # [9]
            float(row["avg_reposts"]),              # [10]
            float(row["text_length_avg"]),          # [11]
            float(row["has_media_ratio"]),          # [12]
            float(row["pagerank"]),                 # [13]
            float(row["eigenvector_centrality"]),   # [14]
            float(row["posting_entropy"]),          # [15]
            float(row["clique_score"]),             # [16]
            float(row["degree_centrality"]),        # [17]
        ],
        dtype=np.float64,
    )
    return full_vector
