from __future__ import annotations
from dataclasses import dataclass
import asyncpg


@dataclass
class SimilarityConfig:
    text_detection_threshold: float = 0.6
    hashtag_variant_threshold: float = 0.8
    hashtag_jaccard_merge: float = 0.5
    url_jaccard_merge: float = 0.5
    narrative_link_threshold: float = 0.5
    min_text_length: int = 30
    paraphrase_window_hours: int = 1
    hashtag_window_hours: int = 1
    min_authors: int = 3


LOAD_SQL = """
SELECT key, value FROM cd_config WHERE key LIKE 'similarity.%'
"""


async def load_similarity_config(pool: asyncpg.Pool) -> SimilarityConfig:
    """Load similarity config from cd_config table. Falls back to defaults."""
    config = SimilarityConfig()

    try:
        async with pool.acquire() as conn:
            rows = await conn.fetch(LOAD_SQL)
    except Exception:
        return config

    lookup = {row["key"]: row["value"] for row in rows}

    def _float(key: str, default: float) -> float:
        return float(lookup.get(f"similarity.{key}", default))

    def _int(key: str, default: int) -> int:
        return int(float(lookup.get(f"similarity.{key}", default)))

    config.text_detection_threshold = _float("text_detection_threshold", config.text_detection_threshold)
    config.hashtag_variant_threshold = _float("hashtag_variant_threshold", config.hashtag_variant_threshold)
    config.hashtag_jaccard_merge = _float("hashtag_jaccard_merge", config.hashtag_jaccard_merge)
    config.url_jaccard_merge = _float("url_jaccard_merge", config.url_jaccard_merge)
    config.narrative_link_threshold = _float("narrative_link_threshold", config.narrative_link_threshold)
    config.min_text_length = _int("min_text_length", config.min_text_length)
    config.paraphrase_window_hours = _int("paraphrase_window_hours", config.paraphrase_window_hours)
    config.hashtag_window_hours = _int("hashtag_window_hours", config.hashtag_window_hours)
    config.min_authors = _int("min_authors", config.min_authors)

    return config
