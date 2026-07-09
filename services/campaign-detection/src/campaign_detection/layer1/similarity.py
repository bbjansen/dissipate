from __future__ import annotations
import asyncpg
from typing import Any

from scipy.stats import poisson

from campaign_detection.config import SimilarityConfig
from campaign_detection.nullrates import NullRates

# Expected rate of paraphrase-level text similarity across independent authors.
# pg_trgm similarity > 0.6 is rare between unrelated posts; we use a generous
# null rate so that only highly unlikely clustering is flagged as significant.
_PARAPHRASE_COLLISION_RATE = 5e-4

# Expected rate of hashtag variant matches (e.g. #StopTheSteal vs #StopTheStea1).
# Typos and intentional variants are uncommon across unrelated authors.
_HASHTAG_VARIANT_RATE = 1e-3


def _paraphrase_pvalue(
    n_peers: int, similarity: float, rate: float = _PARAPHRASE_COLLISION_RATE
) -> float:
    """P-value for co_text_paraphrase.

    Higher similarity scores reduce the expected collision rate (exact
    copies are rarer than loose paraphrases).  The Poisson survival function
    gives the probability of seeing n_peers or more matches by chance.  *rate*
    is the per-platform paraphrase collision base rate.
    """
    # Scale collision rate inversely with similarity (similarity 1.0 = rarest)
    adjusted_rate = rate * (1.0 - similarity + 0.1)
    return float(poisson.sf(n_peers - 1, max(adjusted_rate, 1e-12)))


def _hashtag_variant_pvalue(n_peers: int, rate: float = _HASHTAG_VARIANT_RATE) -> float:
    """P-value for co_hashtag_variant using Poisson survival function.

    *rate* is the per-platform hashtag-variant match base rate.
    """
    return float(poisson.sf(n_peers - 1, rate))


CO_TEXT_PARAPHRASE_SQL = """
WITH candidates AS (
    SELECT
        text_excerpt,
        ARRAY_AGG(DISTINCT platform_author_id) AS authors
    FROM cd_observations
    WHERE platform = $1
      AND observed_at >= $2
      AND observed_at < $2 + make_interval(hours => $3)
      AND text_excerpt IS NOT NULL
      AND length(text_excerpt) > $4
      AND deleted_at IS NULL
    GROUP BY text_excerpt
),
pairs AS (
    SELECT
        c1.text_excerpt AS text_a,
        c2.text_excerpt AS text_b,
        similarity(c1.text_excerpt, c2.text_excerpt) AS sim,
        c1.authors || c2.authors AS combined_authors
    FROM candidates c1
    JOIN candidates c2
        ON c1.text_excerpt < c2.text_excerpt
        AND c1.text_excerpt % c2.text_excerpt
        AND similarity(c1.text_excerpt, c2.text_excerpt) > $5
)
SELECT
    text_a, text_b, sim,
    ARRAY(SELECT DISTINCT unnest(combined_authors)) AS peer_ids
FROM pairs
WHERE array_length(ARRAY(SELECT DISTINCT unnest(combined_authors)), 1) >= $6
LIMIT 10000
"""

CO_HASHTAG_VARIANT_SQL = """
WITH recent_tags AS (
    SELECT DISTINCT
        unnest(hashtags) AS tag,
        platform_author_id
    FROM cd_observations
    WHERE platform = $1
      AND observed_at >= $2
      AND observed_at < $2 + make_interval(hours => $3)
      AND hashtags IS NOT NULL
      AND array_length(hashtags, 1) > 0
      AND deleted_at IS NULL
),
variant_pairs AS (
    SELECT
        h1.tag AS tag_a,
        h2.tag AS tag_b,
        similarity(h1.tag, h2.tag) AS sim,
        ARRAY_AGG(DISTINCT h1.platform_author_id) ||
        ARRAY_AGG(DISTINCT h2.platform_author_id) AS combined_authors
    FROM recent_tags h1
    JOIN recent_tags h2
        ON h1.tag < h2.tag
        AND h1.tag != h2.tag
        AND similarity(h1.tag, h2.tag) > $4
        AND similarity(h1.tag, h2.tag) < 1.0
        AND h1.platform_author_id != h2.platform_author_id
    GROUP BY h1.tag, h2.tag
)
SELECT tag_a, tag_b, sim,
       ARRAY(SELECT DISTINCT unnest(combined_authors)) AS peer_ids
FROM variant_pairs
WHERE array_length(ARRAY(SELECT DISTINCT unnest(combined_authors)), 1) >= $5
LIMIT 10000
"""


async def detect_co_text_paraphrase(
    pool: asyncpg.Pool,
    config: SimilarityConfig,
    platform: str,
    window_start,
    null_rates: "NullRates | None" = None,
) -> list[dict[str, Any]]:
    """Detect coordinated posting of paraphrased text using pg_trgm similarity.

    Each flag includes a ``p_value`` from a Poisson test measuring the
    probability of this level of text similarity across authors by chance.
    """
    flags: list[dict[str, Any]] = []
    rates = null_rates if null_rates is not None else NullRates()

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            CO_TEXT_PARAPHRASE_SQL,
            platform,
            window_start,
            config.paraphrase_window_hours,
            config.min_text_length,
            config.text_detection_threshold,
            config.min_authors,
        )

    for row in rows:
        peer_ids = [str(p) for p in row["peer_ids"]]
        avg_sim = float(row["sim"])
        peer_scale = min(1.0, len(peer_ids) / 8)
        confidence = avg_sim * peer_scale

        flags.append({
            "type": "co_text_paraphrase",
            "confidence": round(confidence, 4),
            "peer_ids": peer_ids,
            "signal_key": row["text_a"][:60],
            "p_value": _paraphrase_pvalue(len(peer_ids), avg_sim, rates.paraphrase),
        })

    return flags


async def detect_co_hashtag_variant(
    pool: asyncpg.Pool,
    config: SimilarityConfig,
    platform: str,
    window_start,
    null_rates: "NullRates | None" = None,
) -> list[dict[str, Any]]:
    """Detect coordinated use of hashtag variants using pg_trgm similarity.

    Each flag includes a ``p_value`` from a Poisson test measuring the
    probability of this many accounts using similar hashtag variants by chance.
    """
    flags: list[dict[str, Any]] = []
    rates = null_rates if null_rates is not None else NullRates()

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            CO_HASHTAG_VARIANT_SQL,
            platform,
            window_start,
            config.hashtag_window_hours,
            config.hashtag_variant_threshold,
            config.min_authors,
        )

    for row in rows:
        peer_ids = [str(p) for p in row["peer_ids"]]
        flags.append({
            "type": "co_hashtag_variant",
            "confidence": 0.5,
            "peer_ids": peer_ids,
            "signal_key": f"{row['tag_a']}~{row['tag_b']}",
            "p_value": _hashtag_variant_pvalue(len(peer_ids), rates.hashtag_variant),
        })

    return flags
