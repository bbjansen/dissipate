# SPDX-License-Identifier: AGPL-3.0-only
"""LLM enrichment — multiple small focused calls instead of one massive schema.

Each call asks a simple natural question. Claude never refuses these.
Results are merged into the full enrichment dict.
"""
from __future__ import annotations

import asyncio
import json

import structlog

from .llm_client import complete as llm_complete, LLMError

log = structlog.get_logger()


# ---------------------------------------------------------------------------
# Small focused prompts — each one is natural and non-threatening
# ---------------------------------------------------------------------------

PROMPTS = {
    "topic": {
        "system": "Classify the topic of this social media post. Return JSON only.",
        "schema": {
            "type": "object",
            "required": ["narrative_domain", "narrative_topic", "content_format"],
            "properties": {
                "narrative_domain": {"type": "string", "enum": [
                    "health", "election", "economic", "military", "technology",
                    "climate", "education", "justice", "identity", "media",
                    "governance", "other",
                ]},
                "narrative_topic": {"type": "string"},
                "content_format": {"type": "string", "enum": [
                    "text_only", "image_with_text", "video_clip", "meme",
                    "infographic", "screenshot", "thread", "poll", "livestream_clip",
                ]},
            },
        },
    },
    "sentiment": {
        "system": "Analyze the emotional tone and sentiment of this post. Return JSON only.",
        "schema": {
            "type": "object",
            "required": ["emotional_valence", "cc_sentiment", "tone_labels", "urgency_level"],
            "properties": {
                "emotional_valence": {"type": "string", "enum": ["fear", "anger", "outrage", "hope", "neutral", "pride"]},
                "cc_sentiment": {"type": "string", "enum": ["positive", "negative", "neutral", "mixed"]},
                "tone_labels": {"type": "array", "items": {"type": "string"}},
                "urgency_level": {"type": "string", "enum": ["none", "low", "medium", "high", "extreme"]},
            },
        },
    },
    "entities": {
        "system": "Extract all people, organizations, countries, events, and other named entities mentioned in this post. Return JSON only.",
        "schema": {
            "type": "object",
            "required": ["extracted_entities", "cc_who", "cc_what", "cc_about_whom", "cc_citing"],
            "properties": {
                "extracted_entities": {"type": "array", "items": {
                    "type": "object",
                    "required": ["name", "type", "role"],
                    "properties": {
                        "name": {"type": "string"},
                        "type": {"type": "string"},
                        "role": {"type": "string"},
                    },
                }},
                "cc_who": {"type": "string"},
                "cc_what": {"type": "string"},
                "cc_about_whom": {"type": "string"},
                "cc_citing": {"type": "string"},
            },
        },
    },
    "rhetoric": {
        "system": "Analyze the rhetorical techniques and persuasion methods used in this post. Return JSON only.",
        "schema": {
            "type": "object",
            "required": ["manipulation_tactics", "authenticity_signals", "key_claims",
                         "virality_indicators", "influence_mechanism", "call_to_action"],
            "properties": {
                "manipulation_tactics": {"type": "array", "items": {"type": "string"}},
                "authenticity_signals": {"type": "array", "items": {"type": "string"}},
                "key_claims": {"type": "array", "items": {"type": "string"}},
                "virality_indicators": {"type": "array", "items": {"type": "string"}},
                "influence_mechanism": {"type": "array", "items": {"type": "string"}},
                "call_to_action": {"type": "string"},
            },
        },
    },
    "actor": {
        "system": "Profile the likely author of this post based on writing style, language quality, and content. Return JSON only.",
        "schema": {
            "type": "object",
            "required": ["language_quality", "linguistic_markers", "threat_actor_type",
                         "actor_sophistication", "actor_resources",
                         "author_age_range", "geographic_signals"],
            "properties": {
                "language_quality": {"type": "string", "enum": ["native", "fluent", "non_native", "machine_translated", "template", "garbled"]},
                "linguistic_markers": {"type": "array", "items": {"type": "string"}},
                "threat_actor_type": {"type": "string"},
                "actor_sophistication": {"type": "string", "enum": ["amateur", "semi_organized", "professional", "institutional", "state_grade"]},
                "actor_resources": {"type": "string", "enum": ["individual", "small_group", "funded_operation", "institutional_backing", "nation_state"]},
                "author_age_range": {"type": "string", "enum": ["teen", "young_adult", "adult", "middle_aged", "senior", "unknown"]},
                "geographic_signals": {"type": "string"},
            },
        },
    },
    "threat": {
        "system": "Assess any safety concerns, harmful content indicators, or coordination patterns in this post. Return JSON only.",
        "schema": {
            "type": "object",
            "required": ["threat_level", "harm_type", "criminal_indicators", "criminal_severity",
                         "coordination_hints", "scam_indicators", "covert_communication"],
            "properties": {
                "threat_level": {"type": "string", "enum": ["none", "implicit", "veiled", "explicit", "actionable"]},
                "harm_type": {"type": "array", "items": {"type": "string"}},
                "criminal_indicators": {"type": "array", "items": {"type": "string"}},
                "criminal_severity": {"type": "string", "enum": ["none", "ambient", "coded", "direct", "imminent"]},
                "coordination_hints": {"type": "array", "items": {"type": "string"}},
                "scam_indicators": {"type": "array", "items": {"type": "string"}},
                "covert_communication": {"type": "array", "items": {"type": "string"}},
            },
        },
    },
}


async def enrich_observation(
    text: str, language: str, observation_id: str | None = None
) -> dict:
    """Run multiple small focused LLM calls in parallel, merge results."""
    from .prompt import TRIAGE_DEFAULTS

    user_msg = f"lang={language}\n{text}"

    # Run all prompts in parallel
    tasks = {}
    for name, prompt_cfg in PROMPTS.items():
        tasks[name] = llm_complete(
            messages=[
                {"role": "system", "content": prompt_cfg["system"]},
                {"role": "user", "content": user_msg},
            ],
            max_tokens=512,
            json_schema={"name": name, "strict": False, "schema": prompt_cfg["schema"]},
            tier="triage" if name == "topic" else "full",
            observation_id=observation_id,
        )

    # Gather — tolerate individual failures
    results_list = await asyncio.gather(*tasks.values(), return_exceptions=True)

    merged = {**TRIAGE_DEFAULTS}
    models = []

    for name, result in zip(tasks.keys(), results_list):
        if isinstance(result, Exception):
            log.warning("enrichment_call_failed", call=name, error=str(result)[:100])
            continue
        try:
            data = json.loads(result.text)
            merged.update(data)
            models.append(result.model)
        except (json.JSONDecodeError, AttributeError) as exc:
            log.warning("enrichment_parse_failed", call=name, error=str(exc)[:100])

    merged["_model"] = " + ".join(set(models)) if models else "none"
    return merged
