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
    """Heuristic confidence score based on enrichment completeness.

    Returns a float 0.0-1.0 indicating how confident we are in the
    enrichment result. Used to determine cache TTL.
    """
    score = 0.0
    # Core fields
    if enrichment.get("narrative_domain") != "other":
        score += 0.1
    if enrichment.get("cc_sentiment") != "mixed":
        score += 0.05
    if enrichment.get("key_claims"):
        score += 0.1
    if enrichment.get("cc_who"):
        score += 0.05
    if enrichment.get("cc_what"):
        score += 0.05
    if enrichment.get("authenticity_signals"):
        score += 0.1
    tones = enrichment.get("tone_labels", [])
    if tones and tones != ["informational"]:
        score += 0.05
    # Manipulation & Scam — high CIB weight
    tactics = enrichment.get("manipulation_tactics", ["none"])
    if tactics != ["none"]:
        score += 0.15
    scams = enrichment.get("scam_indicators", ["none"])
    if scams != ["none"]:
        score += 0.1
    # Threat & Harm
    if enrichment.get("threat_level", "none") != "none":
        score += 0.05
    # Language fingerprinting
    if enrichment.get("language_quality") in ("machine_translated", "template", "garbled"):
        score += 0.1
    # Coordination signals from text — strong CIB indicator
    hints = enrichment.get("coordination_hints", ["none"])
    if hints != ["none"]:
        score += 0.15
    # Actor type identified
    if enrichment.get("threat_actor_type", "none") not in ("none", "unknown"):
        score += 0.1
    return min(score, 1.0)
