# SPDX-License-Identifier: AGPL-3.0-only
"""Redis caching for cognitive enrichment results."""
from __future__ import annotations

import json

import redis.asyncio as redis
import structlog

log = structlog.get_logger()

CACHE_KEY_PREFIX = "llm_enrich:v2"
CACHE_TTL_DEFAULT = 24 * 3600          # 24 hours
CACHE_TTL_HIGH_CONFIDENCE = 72 * 3600  # 72 hours


def make_cache_key(text_hash: str, language: str = "und") -> str:
    """Build the cache key for a given text hash and language."""
    return f"{CACHE_KEY_PREFIX}:{text_hash}:{language}"


async def get_cached_enrichment(
    redis_client: redis.Redis, text_hash: str, language: str = "und",
) -> dict | None:
    """Return cached enrichment dict or None on miss."""
    cache_key = make_cache_key(text_hash, language)
    cached = await redis_client.get(cache_key)
    if cached:
        log.info("cache_hit", text_hash=text_hash, language=language)
        return json.loads(cached)
    return None


async def set_cached_enrichment(
    redis_client: redis.Redis,
    text_hash: str,
    enrichment: dict,
    confidence: float,
    language: str = "und",
) -> None:
    """Store enrichment in cache with confidence-based TTL."""
    cache_key = make_cache_key(text_hash, language)
    ttl = CACHE_TTL_HIGH_CONFIDENCE if confidence >= 0.8 else CACHE_TTL_DEFAULT
    await redis_client.setex(cache_key, ttl, json.dumps(enrichment))


def assess_confidence(enrichment: dict) -> float:
    """How RELIABLY the model produced this enrichment — 0.0-1.0.

    Based on model CERTAINTY, not on how "interesting" the labels are. The old
    version added confidence for any non-default manipulation/coordination/
    threat label, so a hallucinated ``rage_farming`` or ``state_sponsored`` tag
    *raised* confidence and *extended* its cache TTL — exactly backwards.

    Certainty signals, both set upstream in enrich_observation:
      - ``_complete``: every active LLM call returned valid structured output.
      - ``_low_confidence``: more than a handful of fields fell back to their
        defaults, i.e. the model gave up on most of the schema.

    Persisted so downstream consumers (dashboard, campaign-detection) can filter
    unreliable rows instead of treating coerced defaults as confident calls.
    """
    base = 0.85 if enrichment.get("_complete") else 0.45
    if enrichment.get("_low_confidence"):
        base -= 0.30
    return round(max(0.1, min(base, 1.0)), 3)
