from __future__ import annotations
import asyncpg
from typing import Any

CO_TWEET_SQL = """
SELECT text_hash, ARRAY_AGG(id ORDER BY observed_at) AS peer_ids
FROM cd_observations
WHERE observed_at > NOW() - make_interval(hours => $1)
  AND text_hash IS NOT NULL
GROUP BY text_hash
HAVING COUNT(DISTINCT platform_author_id) >= 2
"""

CO_TWEET_SCOPED_SQL = """
SELECT g.text_hash, g.peer_ids
FROM (
    SELECT text_hash, ARRAY_AGG(id ORDER BY observed_at) AS peer_ids
    FROM cd_observations
    WHERE observed_at > NOW() - make_interval(hours => $1)
      AND text_hash IS NOT NULL
    GROUP BY text_hash
    HAVING COUNT(DISTINCT platform_author_id) >= 2
) g
WHERE EXISTS (
    SELECT 1 FROM cd_observations o
    WHERE o.text_hash = g.text_hash
      AND o.platform_author_id = $2
      AND o.observed_at > NOW() - make_interval(hours => $1)
)
"""

CO_LINK_SQL = """
SELECT url, ARRAY_AGG(DISTINCT id) AS peer_ids
FROM cd_observations, UNNEST(urls) AS url
WHERE observed_at > NOW() - make_interval(hours => $1)
  AND deleted_at IS NULL
GROUP BY url
HAVING COUNT(DISTINCT platform_author_id) >= 3
"""
# NOTE: PostgreSQL does NOT allow ORDER BY inside ARRAY_AGG(DISTINCT ...).
# Using ARRAY_AGG(DISTINCT id) without ORDER BY is the correct form.
# If a sorted result is required, wrap in: ARRAY(SELECT unnest(...) ORDER BY 1).

CO_LINK_SCOPED_SQL = """
SELECT g.url, g.peer_ids
FROM (
    SELECT url, ARRAY_AGG(DISTINCT id) AS peer_ids
    FROM cd_observations, UNNEST(urls) AS url
    WHERE observed_at > NOW() - make_interval(hours => $1)
      AND deleted_at IS NULL
    GROUP BY url
    HAVING COUNT(DISTINCT platform_author_id) >= 3
) g
WHERE EXISTS (
    SELECT 1 FROM cd_observations o, UNNEST(o.urls) AS ou
    WHERE ou = g.url
      AND o.platform_author_id = $2
      AND o.observed_at > NOW() - make_interval(hours => $1)
      AND o.deleted_at IS NULL
)
"""

CO_REPLY_SQL = """
    -- NOTE: co_reply always uses a fixed 10-minute window per spec (section 2.3),
    -- regardless of the lookback_hours parameter (which applies to co_tweet and co_link only).
    SELECT reply_to_id, ARRAY_AGG(id ORDER BY observed_at) AS peer_ids
    FROM cd_observations
    WHERE observed_at > NOW() - INTERVAL '10 minutes'
      AND reply_to_id IS NOT NULL
      AND deleted_at IS NULL
    GROUP BY reply_to_id
    HAVING COUNT(DISTINCT platform_author_id) >= 3
"""

CO_REPLY_SCOPED_SQL = """
    SELECT g.reply_to_id, g.peer_ids
    FROM (
        SELECT reply_to_id, ARRAY_AGG(id ORDER BY observed_at) AS peer_ids
        FROM cd_observations
        WHERE observed_at > NOW() - INTERVAL '10 minutes'
          AND reply_to_id IS NOT NULL
          AND deleted_at IS NULL
        GROUP BY reply_to_id
        HAVING COUNT(DISTINCT platform_author_id) >= 3
    ) g
    WHERE EXISTS (
        SELECT 1 FROM cd_observations o
        WHERE o.reply_to_id = g.reply_to_id
          AND o.platform_author_id = $1
          AND o.observed_at > NOW() - INTERVAL '10 minutes'
          AND o.deleted_at IS NULL
    )
"""


async def detect_co_signals(
    pool: asyncpg.Pool,
    lookback_hours: int = 1,
    platform_author_id: str | None = None,
) -> list[dict[str, Any]]:
    """Aggregate co-tweet (2+ authors same text_hash), co-link (3+ authors same URL
    within lookback_hours), and co-reply (3+ accounts same reply_to_id in 10 min).

    Args:
        lookback_hours: Window for co_tweet and co_link signals.
                        co_reply always uses a fixed 10-minute window per spec section 2.3.
        platform_author_id: When provided, only return signals involving this author.
                            This scopes results to the current observation's context
                            instead of returning all system-wide co-signals.
    """
    flags: list[dict[str, Any]] = []
    scoped = platform_author_id is not None

    async with pool.acquire() as conn:
        if scoped:
            tweet_rows = await conn.fetch(CO_TWEET_SCOPED_SQL, lookback_hours, platform_author_id)
        else:
            tweet_rows = await conn.fetch(CO_TWEET_SQL, lookback_hours)
        for row in tweet_rows:
            flags.append({
                "type": "co_tweet",
                "confidence": 0.8,
                "peer_ids": [str(p) for p in row["peer_ids"]],
                "signal_key": row["text_hash"],
            })

        if scoped:
            link_rows = await conn.fetch(CO_LINK_SCOPED_SQL, lookback_hours, platform_author_id)
        else:
            link_rows = await conn.fetch(CO_LINK_SQL, lookback_hours)
        for row in link_rows:
            flags.append({
                "type": "co_link",
                "confidence": 0.7,
                "peer_ids": [str(p) for p in row["peer_ids"]],
                "signal_key": row["url"],
            })

        if scoped:
            reply_rows = await conn.fetch(CO_REPLY_SCOPED_SQL, platform_author_id)
        else:
            reply_rows = await conn.fetch(CO_REPLY_SQL)
        for row in reply_rows:
            flags.append({
                "type": "co_reply",
                "confidence": 0.6,
                "peer_ids": [str(p) for p in row["peer_ids"]],
                "signal_key": row["reply_to_id"],
            })

    return flags
