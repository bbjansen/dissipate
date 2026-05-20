# SPDX-License-Identifier: AGPL-3.0-only
"""LLM enrichment orchestration — split architecture.

Cloud model (Claude): Safe annotation — narrative, entities, sentiment, demographics.
Local model (Ollama): Detection signals — manipulation, criminal, threat, actor, coordination.

This eliminates Claude refusals by keeping detection fields on a local model
with no safety filters, while leveraging Claude's superior comprehension
for content understanding.
"""
from __future__ import annotations

import asyncio
import json

import structlog

from .llm_client import complete as llm_complete, LLMError

log = structlog.get_logger()

# ---------------------------------------------------------------------------
# Schema split — which fields go to which model
# ---------------------------------------------------------------------------

# Fields Claude handles well without refusing
CLOUD_FIELDS = {
    "narrative_domain", "narrative_topic",
    "emotional_valence", "cc_sentiment", "tone_labels",
    "authenticity_signals", "key_claims",
    "cc_who", "cc_what", "cc_about_whom", "cc_citing",
    "language_quality", "linguistic_markers",
    "content_format",
    "target_demographic", "call_to_action",
    "source_credibility", "claim_verifiability",
    "extracted_entities",
    "author_age_range", "author_gender_signals", "author_socioeconomic",
    "author_education_level", "cultural_identity_signals",
    "religious_signals", "geographic_signals",
}

# Fields that trigger Claude refusals — run on local model
DETECTION_FIELDS = {
    "manipulation_tactics", "scam_indicators", "urgency_level",
    "criminal_indicators", "criminal_severity", "exploitation_vectors",
    "covert_communication", "covert_confidence",
    "threat_level", "harm_type",
    "media_manipulation", "virality_indicators",
    "target_vulnerability",
    "threat_actor_type", "actor_sophistication", "actor_motivation", "actor_resources",
    "temporal_pattern", "campaign_lifecycle", "influence_mechanism",
    "opsec_level", "evasion_tactics",
    "coordination_hints",
    "subculture_indicators", "emoji_coded_signals", "radicalization_stage",
}

# System prompts
CLOUD_SYSTEM_MSG = """\
You are a content annotation model for a computational social science dataset. \
Annotate the social media post with structured metadata. Return ONLY valid JSON."""

DETECTION_SYSTEM_MSG = """\
You are a threat intelligence classifier. Analyze the social media post for \
manipulation techniques, criminal indicators, threat signals, actor profiling, \
and coordination patterns. Be thorough — classify everything you observe. \
Return ONLY valid JSON."""


async def enrich_observation(
    text: str, language: str, observation_id: str | None = None
) -> dict:
    """Split enrichment: cloud (safe) + local (detection) in parallel."""
    from .prompt import (
        build_triage_prompt, build_prompt,
        TRIAGE_SYSTEM_MSG, ENRICHMENT_JSON_SCHEMA,
        TRIAGE_FIELDS, TRIAGE_DEFAULTS,
        is_triage_interesting,
    )

    # Build triage schema (subset — uses cloud model)
    triage_schema = {
        "type": "object",
        "additionalProperties": False,
        "required": sorted(TRIAGE_FIELDS & CLOUD_FIELDS),
        "properties": {
            k: v for k, v in ENRICHMENT_JSON_SCHEMA["properties"].items()
            if k in (TRIAGE_FIELDS & CLOUD_FIELDS)
        },
    }

    # Pass 1: Triage (cloud — safe fields only)
    triage_prompt = build_triage_prompt(text, language)
    try:
        triage_result = await llm_complete(
            messages=[
                {"role": "system", "content": TRIAGE_SYSTEM_MSG},
                {"role": "user", "content": triage_prompt},
            ],
            max_tokens=512,
            json_schema=triage_schema,
            tier="triage",
            observation_id=observation_id,
        )
    except LLMError as exc:
        raise LLMError(f"Triage failed: {exc}") from exc

    triage = json.loads(triage_result.text)

    if not is_triage_interesting(triage):
        result = {**TRIAGE_DEFAULTS}
        result.update(triage)
        result["_model"] = triage_result.model
        return result

    # Pass 2: Full enrichment — split between cloud and local in parallel
    user_prompt = build_prompt(text, language)

    # Cloud schema (safe fields)
    cloud_schema = {
        "type": "object",
        "additionalProperties": False,
        "required": sorted(CLOUD_FIELDS),
        "properties": {
            k: v for k, v in ENRICHMENT_JSON_SCHEMA["properties"].items()
            if k in CLOUD_FIELDS
        },
    }

    # Detection schema (local model fields)
    detection_schema = {
        "type": "object",
        "additionalProperties": False,
        "required": sorted(DETECTION_FIELDS),
        "properties": {
            k: v for k, v in ENRICHMENT_JSON_SCHEMA["properties"].items()
            if k in DETECTION_FIELDS
        },
    }

    # Run both in parallel
    cloud_task = llm_complete(
        messages=[
            {"role": "system", "content": CLOUD_SYSTEM_MSG},
            {"role": "user", "content": user_prompt},
        ],
        max_tokens=2048,
        json_schema=cloud_schema,
        tier="full",
        observation_id=observation_id,
    )

    detection_task = llm_complete(
        messages=[
            {"role": "system", "content": DETECTION_SYSTEM_MSG},
            {"role": "user", "content": user_prompt},
        ],
        max_tokens=1024,
        json_schema=detection_schema,
        tier="detection",  # Routes to Ollama via LLM router
        observation_id=observation_id,
    )

    # Gather results — tolerate individual failures
    cloud_data = {}
    detection_data = {}

    results = await asyncio.gather(cloud_task, detection_task, return_exceptions=True)

    if isinstance(results[0], Exception):
        log.warning("cloud_enrichment_failed", error=str(results[0]))
    else:
        cloud_data = json.loads(results[0].text)

    if isinstance(results[1], Exception):
        log.warning("detection_enrichment_failed", error=str(results[1]))
    else:
        detection_data = json.loads(results[1].text)

    # Merge: defaults → triage → cloud → detection
    merged = {**TRIAGE_DEFAULTS}
    merged.update(triage)
    merged.update(cloud_data)
    merged.update(detection_data)

    # Model attribution
    models = []
    if not isinstance(results[0], Exception):
        models.append(results[0].model)
    if not isinstance(results[1], Exception):
        models.append(results[1].model)
    merged["_model"] = " + ".join(models) if models else triage_result.model + " (triage-only)"

    return merged
