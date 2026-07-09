from __future__ import annotations
import asyncpg
from typing import Any

from scipy.stats import binomtest, poisson

from campaign_detection.nullrates import NullRates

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

# Expected collision rate for text-hash exact matches.  SHA-256 truncated to
# 64-hex-char hashes yield ~2^-256 random collision probability, but copy-paste
# bots repost identical text, so we model the null as a generous base rate of
# 1-in-10 000 posts being an accidental duplicate.
_TEXT_HASH_COLLISION_RATE = 1e-4

# Expected URL sharing rate (null hypothesis): the probability that any given
# account shares a specific URL within the lookback window by chance.  Set
# conservatively high because popular URLs are shared frequently.
_URL_SHARE_RATE = 5e-3

# Co-reply: expected rate that a random account replies to a specific post
# within the 10-minute window.  Reply-heavy threads on popular posts can
# easily hit 3+ authors, so we use a generous null rate.
_REPLY_RATE = 1e-2


def _co_tweet_pvalue(n_peers: int, lookback_hours: int, rate: float = _TEXT_HASH_COLLISION_RATE) -> float:
    """P-value for co_tweet: probability of n_peers or more accounts posting the
    exact same text hash within lookback_hours by chance.

    Uses the Poisson survival function with lambda = expected number of
    collisions in the window.  Wider windows increase the expected collision
    count, making the test appropriately less significant.  *rate* is the
    per-window text-hash duplication base rate (per-platform empirical value
    when available; defaults to the built-in constant).
    """
    expected = rate * lookback_hours
    return float(poisson.sf(n_peers - 1, expected))


def _co_link_pvalue(n_peers: int, lookback_hours: int, rate: float = _URL_SHARE_RATE) -> float:
    """P-value for co_link: probability of n_peers or more accounts sharing the
    same URL within lookback_hours by chance.

    Uses the Poisson survival function.  The null rate is higher than
    text-hash because URL sharing is more common organically.  *rate* is the
    per-platform URL-sharing base rate.
    """
    expected = rate * lookback_hours
    return float(poisson.sf(n_peers - 1, expected))


def _co_reply_pvalue(n_peers: int, rate: float = _REPLY_RATE) -> float:
    """P-value for co_reply: probability of n_peers or more accounts replying to
    the same post within a 10-minute window by chance.

    Uses a binomial test: each of n_peers accounts independently has
    probability *rate* of replying to this specific post in the window
    (per-platform empirical reply density when available).
    """
    result = binomtest(n_peers, n_peers, rate, alternative="greater")
    return float(result.pvalue)


async def detect_co_signals(
    pool: asyncpg.Pool,
    lookback_hours: int = 1,
    platform_author_id: str | None = None,
    null_rates: "NullRates | None" = None,
) -> list[dict[str, Any]]:
    """Aggregate co-tweet (2+ authors same text_hash), co-link (3+ authors same URL
    within lookback_hours), and co-reply (3+ accounts same reply_to_id in 10 min).

    Each flag includes a ``p_value`` from a statistical test measuring the
    probability of observing the signal by chance under the null hypothesis.

    Args:
        lookback_hours: Window for co_tweet and co_link signals.
                        co_reply always uses a fixed 10-minute window per spec section 2.3.
        platform_author_id: When provided, only return signals involving this author.
                            This scopes results to the current observation's context
                            instead of returning all system-wide co-signals.
    """
    flags: list[dict[str, Any]] = []
    scoped = platform_author_id is not None
    rates = null_rates if null_rates is not None else NullRates()

    async with pool.acquire() as conn:
        if scoped:
            tweet_rows = await conn.fetch(CO_TWEET_SCOPED_SQL, lookback_hours, platform_author_id)
        else:
            tweet_rows = await conn.fetch(CO_TWEET_SQL, lookback_hours)
        for row in tweet_rows:
            peer_ids = [str(p) for p in row["peer_ids"]]
            flags.append({
                "type": "co_tweet",
                "confidence": 0.8,
                "peer_ids": peer_ids,
                "signal_key": row["text_hash"],
                "window_hours": lookback_hours,
                "p_value": _co_tweet_pvalue(len(peer_ids), lookback_hours, rates.text_hash),
            })

        if scoped:
            link_rows = await conn.fetch(CO_LINK_SCOPED_SQL, lookback_hours, platform_author_id)
        else:
            link_rows = await conn.fetch(CO_LINK_SQL, lookback_hours)
        for row in link_rows:
            peer_ids = [str(p) for p in row["peer_ids"]]
            flags.append({
                "type": "co_link",
                "confidence": 0.7,
                "peer_ids": peer_ids,
                "signal_key": row["url"],
                "window_hours": lookback_hours,
                "p_value": _co_link_pvalue(len(peer_ids), lookback_hours, rates.url_share),
            })

        if scoped:
            reply_rows = await conn.fetch(CO_REPLY_SCOPED_SQL, platform_author_id)
        else:
            reply_rows = await conn.fetch(CO_REPLY_SQL)
        for row in reply_rows:
            peer_ids = [str(p) for p in row["peer_ids"]]
            flags.append({
                "type": "co_reply",
                "confidence": 0.6,
                "peer_ids": peer_ids,
                "signal_key": row["reply_to_id"],
                "window_hours": lookback_hours,
                "p_value": _co_reply_pvalue(len(peer_ids), rates.reply),
            })

    return flags
