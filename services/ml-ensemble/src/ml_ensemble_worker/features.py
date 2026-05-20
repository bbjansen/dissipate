# SPDX-License-Identifier: AGPL-3.0-only
"""Feature vector assembly for the ML ensemble per spec section 2.8."""
from __future__ import annotations

from datetime import datetime, timezone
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
        # Step 1: Account features (including graph metrics)
        # Use dynamic column detection to gracefully handle missing columns
        graph_cols = ""
        try:
            col_check = await conn.fetch("""
                SELECT column_name FROM information_schema.columns
                WHERE table_name = 'accounts'
                  AND column_name IN ('pagerank', 'eigenvector_centrality',
                                      'posting_entropy', 'clique_score',
                                      'degree_centrality')
            """)
            available_graph_cols = {r["column_name"] for r in col_check}
        except Exception:
            available_graph_cols = set()

        graph_select_parts = []
        for col in ("pagerank", "eigenvector_centrality", "posting_entropy",
                     "clique_score", "degree_centrality"):
            if col in available_graph_cols:
                graph_select_parts.append(f"{col}")
            else:
                default = "0" if col == "degree_centrality" else "0.0"
                graph_select_parts.append(f"{default} AS {col}")

        graph_cols = ", " + ", ".join(graph_select_parts)

        account = await conn.fetchrow(
            f"""
            SELECT posting_regularity,
                   avg_post_interval_s,
                   burst_score,
                   first_seen_at
                   {graph_cols}
            FROM accounts
            WHERE platform_author_id = $1 AND platform = $2
            """,
            platform_author_id,
            platform,
        )
        if account is None:
            log.warning(
                "account_not_found",
                platform_author_id=platform_author_id,
                platform=platform,
            )
            return None

        posting_regularity = float(account["posting_regularity"] or 0.0)
        avg_post_interval_s = float(account["avg_post_interval_s"] or 0.0)
        burst_score = float(account["burst_score"] or 0.0)

        # Graph / entropy features
        pagerank = float(account["pagerank"] or 0.0)
        eigenvector_centrality = float(account["eigenvector_centrality"] or 0.0)
        posting_entropy = float(account["posting_entropy"] or 0.0)
        clique_score = float(account["clique_score"] or 0.0)
        degree_centrality = float(account["degree_centrality"] or 0)

        # Account age from first_seen_at
        first_seen = account["first_seen_at"]
        if first_seen:
            if first_seen.tzinfo is None:
                first_seen = first_seen.replace(tzinfo=timezone.utc)
            account_age_days = (
                datetime.now(timezone.utc) - first_seen
            ).total_seconds() / 86400.0
        else:
            account_age_days = 0.0

        # Follower/following from latest observations
        ff_row = await conn.fetchrow(
            """
            SELECT
                COALESCE(MAX(o.likes), 0) AS max_followers_proxy,
                COALESCE(MAX(o.reposts), 0) AS max_following_proxy
            FROM observations o
            WHERE o.platform_author_id = $1 AND o.platform = $2
            """,
            platform_author_id,
            platform,
        )
        followers = float(ff_row["max_followers_proxy"]) if ff_row else 0.0
        following = float(ff_row["max_following_proxy"]) if ff_row else 0.0
        follower_following_ratio = (
            followers / max(following, 1.0)
        )

        # Step 2: Edge summary
        edge_counts = await conn.fetch(
            """
            SELECT edge_type, COUNT(*) AS cnt
            FROM edges
            WHERE source_platform_author_id = $1 AND platform = $2
            GROUP BY edge_type
            """,
            platform_author_id,
            platform,
        )
        edge_map = {row["edge_type"]: int(row["cnt"]) for row in edge_counts}
        reply_edge_count = float(edge_map.get("reply", 0))
        repost_edge_count = float(edge_map.get("repost", 0))
        co_timing_edge_count = float(edge_map.get("co_timing", 0))

        # Step 3: Observation features
        obs_stats = await conn.fetchrow(
            """
            SELECT
                COALESCE(AVG(cascade_depth), 0) AS avg_cascade_depth,
                COALESCE(AVG(likes), 0)         AS avg_likes,
                COALESCE(AVG(reposts), 0)       AS avg_reposts,
                COALESCE(AVG(text_length), 0)   AS text_length_avg,
                COALESCE(
                    AVG(CASE WHEN has_media THEN 1.0 ELSE 0.0 END),
                    0
                ) AS has_media_ratio
            FROM observations
            WHERE platform_author_id = $1 AND platform = $2
            """,
            platform_author_id,
            platform,
        )

        avg_cascade_depth = float(obs_stats["avg_cascade_depth"])
        avg_likes = float(obs_stats["avg_likes"])
        avg_reposts = float(obs_stats["avg_reposts"])
        text_length_avg = float(obs_stats["text_length_avg"])
        has_media_ratio = float(obs_stats["has_media_ratio"])

    # Step 4: Assemble in spec order (18 features)
    full_vector = np.array(
        [
            posting_regularity,       # [0]
            avg_post_interval_s,      # [1]
            burst_score,              # [2]
            follower_following_ratio,  # [3]
            account_age_days,         # [4]
            reply_edge_count,         # [5]
            repost_edge_count,        # [6]
            co_timing_edge_count,     # [7]
            avg_cascade_depth,        # [8]
            avg_likes,                # [9]
            avg_reposts,              # [10]
            text_length_avg,          # [11]
            has_media_ratio,          # [12]
            pagerank,                 # [13]
            eigenvector_centrality,   # [14]
            posting_entropy,          # [15]
            clique_score,             # [16]
            degree_centrality,        # [17]
        ],
        dtype=np.float64,
    )
    return full_vector
