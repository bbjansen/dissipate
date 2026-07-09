"""Per-platform null-hypothesis base rates for Layer 1 significance testing.

The Layer 1 p-value tests (co-tweet, co-link, co-reply, paraphrase, hashtag
variant) each need a *null rate*: the probability that the signal arises by
chance on that platform.  These were previously hard-coded module constants,
identical across every platform.  A copy-paste duplicate is far more common on
a high-volume text platform than on a link-sharing one, so a single global
constant either over- or under-flags depending on the platform.

This module keeps the hard-coded values as **defaults** and layers two things
on top:

* ``load_null_rates`` — read per-platform overrides from ``cd_config``
  (``nullrate.<platform>.<signal>``), falling back to ``nullrate.default.<signal>``
  and finally the built-in constant.
* ``estimate_and_store_null_rates`` — measure the empirical base rate of the
  three directly-observable signals (text-hash duplication, URL sharing, reply
  density) per platform from ``cd_observations`` and persist them so the tests
  are data-driven.

The two similarity signals (paraphrase, hashtag variant) are *not* auto-measured
— estimating them requires an O(n²) pg_trgm scan — but remain fully configurable
via ``cd_config`` with the documented defaults.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict

import asyncpg
import structlog

log = structlog.get_logger()


# --- Built-in defaults (the historical hard-coded constants) ----------------
# text-hash exact-duplicate base rate (copy-paste bots repost identical text).
DEFAULT_TEXT_HASH_RATE = 1e-4
# URL sharing base rate (popular URLs are shared frequently and organically).
DEFAULT_URL_SHARE_RATE = 5e-3
# base rate of a random account replying to a specific post in the window.
DEFAULT_REPLY_RATE = 1e-2
# paraphrase-level text-similarity collision rate (pg_trgm > threshold).
DEFAULT_PARAPHRASE_RATE = 5e-4
# hashtag-variant match rate (typos / intentional variants across authors).
DEFAULT_HASHTAG_VARIANT_RATE = 1e-3

# Empirical rates are clamped into sane bands so a sparse or degenerate sample
# cannot drive a rate to 0 (every signal significant) or to ~1 (nothing ever
# significant).  These bands bracket the built-in defaults by ~2 orders.
_TEXT_HASH_BAND = (1e-6, 5e-2)
_URL_SHARE_BAND = (1e-4, 1e-1)
_REPLY_BAND = (1e-4, 1e-1)

# Minimum sample size before an empirical estimate is trusted over the default.
_MIN_SAMPLE = 200


@dataclass
class NullRates:
    """Null-hypothesis base rates for one platform."""

    text_hash: float = DEFAULT_TEXT_HASH_RATE
    url_share: float = DEFAULT_URL_SHARE_RATE
    reply: float = DEFAULT_REPLY_RATE
    paraphrase: float = DEFAULT_PARAPHRASE_RATE
    hashtag_variant: float = DEFAULT_HASHTAG_VARIANT_RATE


# Field name -> built-in default, used by both loader and estimator.
_FIELD_DEFAULTS: dict[str, float] = asdict(NullRates())


def _clamp(value: float, band: tuple[float, float]) -> float:
    lo, hi = band
    return max(lo, min(hi, value))


_LOAD_SQL = """
SELECT key, value FROM cd_config WHERE key LIKE 'nullrate.%'
"""


async def load_null_rates(pool: asyncpg.Pool, platform: str) -> NullRates:
    """Load null rates for *platform*.

    Resolution order per signal: ``nullrate.<platform>.<signal>`` →
    ``nullrate.default.<signal>`` → built-in constant.  Never raises: any DB or
    parse failure falls back to defaults so scoring keeps working.
    """
    rates = NullRates()

    try:
        async with pool.acquire() as conn:
            rows = await conn.fetch(_LOAD_SQL)
    except Exception as exc:  # pragma: no cover - defensive
        log.warning("nullrate_load_failed", error=str(exc))
        return rates

    lookup = {row["key"]: row["value"] for row in rows}

    for field in _FIELD_DEFAULTS:
        raw = (
            lookup.get(f"nullrate.{platform}.{field}")
            or lookup.get(f"nullrate.default.{field}")
        )
        if raw is None:
            continue
        try:
            setattr(rates, field, float(raw))
        except (TypeError, ValueError):
            log.warning("nullrate_parse_failed", platform=platform, field=field, value=raw)

    return rates


# Empirical estimation: measure the base rate of each directly-observable signal
# per platform over a recent window.  Each rate is the fraction of observations
# that participate in a cross-author collision (duplicate text, shared URL) or,
# for replies, the base reply density.
_ESTIMATE_SQL = """
WITH obs AS (
    SELECT id, platform, text_hash, urls, reply_to_id
    FROM cd_observations
    WHERE observed_at > NOW() - make_interval(hours => $1)
      AND deleted_at IS NULL
),
text_dup AS (
    SELECT platform, text_hash,
           COUNT(*) AS n,
           COUNT(DISTINCT platform_author_id) AS n_authors
    FROM cd_observations
    WHERE observed_at > NOW() - make_interval(hours => $1)
      AND deleted_at IS NULL
      AND text_hash IS NOT NULL
    GROUP BY platform, text_hash
),
url_expand AS (
    SELECT platform, platform_author_id, url
    FROM cd_observations, UNNEST(urls) AS url
    WHERE observed_at > NOW() - make_interval(hours => $1)
      AND deleted_at IS NULL
),
url_dup AS (
    SELECT platform, url, COUNT(*) AS n
    FROM url_expand
    GROUP BY platform, url
)
SELECT
    o.platform AS platform,
    COUNT(*) AS total,
    COUNT(*) FILTER (WHERE o.reply_to_id IS NOT NULL) AS replies,
    (
        SELECT COALESCE(SUM(td.n) FILTER (WHERE td.n_authors >= 2), 0)
        FROM text_dup td WHERE td.platform = o.platform
    ) AS dup_text_posts,
    (
        SELECT COALESCE(SUM(ud.n) FILTER (WHERE ud.n >= 2), 0)
        FROM url_dup ud WHERE ud.platform = o.platform
    ) AS dup_url_shares,
    (
        SELECT COUNT(*) FROM url_expand ue WHERE ue.platform = o.platform
    ) AS total_url_shares
FROM obs o
GROUP BY o.platform
"""

_UPSERT_SQL = """
INSERT INTO cd_config (key, value)
VALUES ($1, $2)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
"""


async def estimate_and_store_null_rates(
    pool: asyncpg.Pool,
    lookback_hours: int = 720,
) -> dict[str, dict[str, float]]:
    """Measure empirical null rates per platform and persist them to cd_config.

    Returns ``{platform: {signal: rate}}`` for the platforms updated.  Platforms
    with fewer than ``_MIN_SAMPLE`` observations are skipped (kept on defaults)
    so a cold start does not overwrite sane defaults with noise.
    """
    async with pool.acquire() as conn:
        rows = await conn.fetch(_ESTIMATE_SQL, lookback_hours)

    updated: dict[str, dict[str, float]] = {}

    for row in rows:
        platform = row["platform"]
        total = int(row["total"] or 0)
        if not platform or total < _MIN_SAMPLE:
            continue

        dup_text = int(row["dup_text_posts"] or 0)
        dup_url = int(row["dup_url_shares"] or 0)
        total_url = int(row["total_url_shares"] or 0)
        replies = int(row["replies"] or 0)

        text_hash = _clamp(dup_text / total, _TEXT_HASH_BAND)
        url_share = _clamp(dup_url / total_url, _URL_SHARE_BAND) if total_url > 0 else DEFAULT_URL_SHARE_RATE
        reply = _clamp(replies / total, _REPLY_BAND)

        measured = {"text_hash": text_hash, "url_share": url_share, "reply": reply}

        async with pool.acquire() as conn:
            async with conn.transaction():
                for signal, rate in measured.items():
                    await conn.execute(
                        _UPSERT_SQL, f"nullrate.{platform}.{signal}", f"{rate:.8g}",
                    )

        updated[platform] = measured
        log.info(
            "nullrate_estimated",
            platform=platform,
            sample=total,
            text_hash=round(text_hash, 6),
            url_share=round(url_share, 6),
            reply=round(reply, 6),
        )

    return updated
