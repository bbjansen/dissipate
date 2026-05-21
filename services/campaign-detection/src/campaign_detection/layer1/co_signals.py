from __future__ import annotations
import math
import asyncpg
from typing import Any

from scipy.stats import binomtest, poisson

# Default analysis windows in hours: 1h (fast coordination), 7d, 30d (sustained ops)
DEFAULT_WINDOWS_HOURS: list[int] = [1, 168, 720]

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


def _co_tweet_pvalue(n_peers: int, window_hours: int) -> float:
    """P-value for co_tweet: probability of n_peers or more accounts posting the
    exact same text hash within window_hours by chance.

    Uses the Poisson survival function with lambda = expected number of
    collisions in the window.  Wider windows increase the expected collision
    count, making the test appropriately less significant.
    """
    # Scale collision rate by window size (more observations = more expected collisions)
    expected = _TEXT_HASH_COLLISION_RATE * window_hours
    # P(X >= n_peers) = 1 - P(X <= n_peers - 1)
    return float(poisson.sf(n_peers - 1, expected))


def _co_link_pvalue(n_peers: int, window_hours: int) -> float:
    """P-value for co_link: probability of n_peers or more accounts sharing the
    same URL within window_hours by chance.

    Uses the Poisson survival function.  The null rate is higher than
    text-hash because URL sharing is more common organically.
    """
    expected = _URL_SHARE_RATE * window_hours
    return float(poisson.sf(n_peers - 1, expected))


def _co_reply_pvalue(n_peers: int) -> float:
    """P-value for co_reply: probability of n_peers or more accounts replying to
    the same post within a 10-minute window by chance.

    Uses a binomial test: each of n_peers accounts independently has
    probability _REPLY_RATE of replying to this specific post in the window.
    """
    result = binomtest(n_peers, n_peers, _REPLY_RATE, alternative="greater")
    return float(result.pvalue)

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


async def _detect_co_signals_single_window(
    pool: asyncpg.Pool,
    lookback_hours: int,
    platform_author_id: str | None,
) -> list[dict[str, Any]]:
    """Run co-signal detection for a single time window.

    Returns flags tagged with window_hours metadata.
    """
    flags: list[dict[str, Any]] = []
    scoped = platform_author_id is not None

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
                "p_value": _co_tweet_pvalue(len(peer_ids), lookback_hours),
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
                "p_value": _co_link_pvalue(len(peer_ids), lookback_hours),
            })

        # co_reply always uses the fixed 10-minute window per spec section 2.3,
        # so it only runs once (for the narrowest window) to avoid duplicates.
        if lookback_hours <= 1:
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
                    "p_value": _co_reply_pvalue(len(peer_ids)),
                })

    return flags


def _deduplicate_multi_window_flags(
    flags: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Deduplicate flags across windows, preferring the narrowest (most specific) window.

    When the same signal (type + signal_key) fires in multiple windows, the narrowest
    window is most precise (tighter temporal coordination). Wider-window-only detections
    are kept as they indicate sustained coordination not visible in short windows.
    """
    best_by_key: dict[tuple[str, str], dict[str, Any]] = {}
    for flag in flags:
        key = (flag["type"], flag.get("signal_key", ""))
        existing = best_by_key.get(key)
        if existing is None or flag["window_hours"] < existing["window_hours"]:
            best_by_key[key] = flag
    return list(best_by_key.values())


async def detect_co_signals(
    pool: asyncpg.Pool,
    lookback_hours: int = 1,
    platform_author_id: str | None = None,
    windows_hours: list[int] | None = None,
) -> list[dict[str, Any]]:
    """Aggregate co-tweet (2+ authors same text_hash), co-link (3+ authors same URL
    within lookback_hours), and co-reply (3+ accounts same reply_to_id in 10 min).

    Supports multi-window analysis: when ``windows_hours`` is provided, each window
    is checked independently and results are deduplicated, preferring the narrowest
    window that detected the signal. Narrower windows indicate tighter temporal
    coordination; wider-window-only detections indicate sustained influence operations.

    Args:
        lookback_hours: Window for co_tweet and co_link signals (used when
                        ``windows_hours`` is not provided, for backward compatibility).
                        co_reply always uses a fixed 10-minute window per spec section 2.3.
        platform_author_id: When provided, only return signals involving this author.
                            This scopes results to the current observation's context
                            instead of returning all system-wide co-signals.
        windows_hours: List of window sizes in hours to check (e.g. ``[1, 168, 720]``
                       for 1h, 7d, 30d). When ``None``, falls back to single-window
                       behavior using ``lookback_hours``.
    """
    if windows_hours is None:
        # Backward-compatible single-window path
        return await _detect_co_signals_single_window(
            pool, lookback_hours, platform_author_id,
        )

    # Multi-window: run each window independently, then deduplicate
    all_flags: list[dict[str, Any]] = []
    for window_h in sorted(windows_hours):
        window_flags = await _detect_co_signals_single_window(
            pool, window_h, platform_author_id,
        )
        all_flags.extend(window_flags)

    return _deduplicate_multi_window_flags(all_flags)
