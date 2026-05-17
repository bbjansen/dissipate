from __future__ import annotations
import asyncpg
from typing import Any

# NOTE: PostgreSQL does NOT support COUNT(DISTINCT ...) inside window functions.
# Instead, we assign each row to a fixed window bucket, count authors per bucket
# using a regular GROUP BY, then join back to find rows whose bucket has
# >= min_authors distinct authors.
CO_ACTION_SQL = """
WITH bucketed AS (
    SELECT
        id,
        platform_author_id,
        observed_at,
        DATE_TRUNC('second', observed_at - (
            EXTRACT(EPOCH FROM observed_at)::int % $1 * INTERVAL '1 second'
        )) AS window_start
    FROM cd_observations
    WHERE observed_at > NOW() - INTERVAL '1 hour'
      AND deleted_at IS NULL
),
window_counts AS (
    SELECT
        window_start,
        COUNT(DISTINCT platform_author_id) AS distinct_authors,
        ARRAY_AGG(DISTINCT id) AS peer_ids
    FROM bucketed
    GROUP BY window_start
)
SELECT DISTINCT ON (b.platform_author_id)
    b.id,
    b.platform_author_id,
    wc.peer_ids AS peer_ids_in_window
FROM bucketed b
JOIN window_counts wc ON wc.window_start = b.window_start
WHERE wc.distinct_authors >= $2
ORDER BY b.platform_author_id, b.observed_at DESC
"""


async def detect_temporal_co_action(
    pool: asyncpg.Pool,
    observation_id: str | None,
    window_seconds: int = 30,
    min_authors: int = 3,
) -> list[dict[str, Any]]:
    """Return temporal_co_action flags for any observation cluster with >= min_authors
    posting within window_seconds of each other in the last hour.

    Consumes from ingest.valid so re-submissions are visible.
    """
    async with pool.acquire() as conn:
        rows = await conn.fetch(CO_ACTION_SQL, window_seconds, min_authors)

    if not rows:
        return []

    # Collapse all matching peer sets into one flag per cluster
    all_peer_ids: list[str] = []
    seen: set[str] = set()
    for row in rows:
        for pid in row["peer_ids_in_window"]:
            pid_str = str(pid)
            if pid_str not in seen:
                seen.add(pid_str)
                all_peer_ids.append(pid_str)

    return [
        {
            "type": "temporal_co_action",
            "confidence": min(1.0, len(rows) / 10),
            "peer_ids": all_peer_ids,
        }
    ]
