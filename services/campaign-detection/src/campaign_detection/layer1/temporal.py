from __future__ import annotations
import asyncpg
from typing import Any

from scipy.stats import binomtest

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
        ARRAY_AGG(DISTINCT platform_author_id) AS peer_ids
    FROM bucketed
    GROUP BY window_start
)
SELECT DISTINCT ON (b.platform_author_id)
    b.id,
    b.platform_author_id,
    wc.peer_ids AS peer_ids_in_window,
    wc.distinct_authors
FROM bucketed b
JOIN window_counts wc ON wc.window_start = b.window_start
WHERE wc.distinct_authors >= $2
ORDER BY b.platform_author_id, b.observed_at DESC
"""

# One hour has 3600 seconds; the probability of a single account posting in a
# specific window_seconds bucket by chance is window_seconds / 3600.
_HOUR_SECONDS = 3600


def _co_timing_pvalue(
    n_authors: int,
    window_seconds: int,
) -> float:
    """Binomial test p-value for temporal co-action.

    Null hypothesis: each account independently posts at a uniformly random
    time within the 1-hour lookback.  The probability of landing in any single
    window_seconds bucket is ``window_seconds / 3600``.

    We test: observing *n_authors* or more successes in *n_authors* trials
    (one-sided, 'greater'), which gives the probability of this level of
    temporal clustering arising by chance.
    """
    p_bucket = window_seconds / _HOUR_SECONDS
    result = binomtest(n_authors, n_authors, p_bucket, alternative="greater")
    return float(result.pvalue)


async def detect_temporal_co_action(
    pool: asyncpg.Pool,
    observation_id: str | None,
    window_seconds: int = 30,
    min_authors: int = 3,
) -> list[dict[str, Any]]:
    """Return temporal_co_action flags for any observation cluster with >= min_authors
    posting within window_seconds of each other in the last hour.

    Consumes from ingest.valid so re-submissions are visible.

    Each flag includes a ``p_value`` from a binomial test measuring the
    probability of this many accounts landing in the same time bucket by chance.
    """
    async with pool.acquire() as conn:
        rows = await conn.fetch(CO_ACTION_SQL, window_seconds, min_authors)

    if not rows:
        return []

    # Collapse all matching peer sets into one flag per cluster
    all_peer_ids: list[str] = []
    seen: set[str] = set()
    max_distinct_authors = 0
    for row in rows:
        distinct = int(row["distinct_authors"])
        if distinct > max_distinct_authors:
            max_distinct_authors = distinct
        for pid in row["peer_ids_in_window"]:
            pid_str = str(pid)
            if pid_str not in seen:
                seen.add(pid_str)
                all_peer_ids.append(pid_str)

    p_value = _co_timing_pvalue(max_distinct_authors, window_seconds)

    return [
        {
            "type": "temporal_co_action",
            "confidence": min(1.0, len(rows) / 10),
            "p_value": p_value,
            "peer_ids": all_peer_ids,
        }
    ]
