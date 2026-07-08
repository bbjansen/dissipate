# SPDX-License-Identifier: AGPL-3.0-only
"""LLM enrichment — simple user-message prompts, no system prompt override.

The Claude Code proxy flags system prompts as injection attempts.
Instead, we ask naturally as a user would — Claude happily answers
classification questions when asked directly.
"""
from __future__ import annotations

import asyncio
import json

import structlog

from .llm_client import LLMResult, complete as llm_complete, LLMError

log = structlog.get_logger()

# ---------------------------------------------------------------------------
# Fan-out prompt definitions
# ---------------------------------------------------------------------------
# Each observation triggers 6 parallel LLM calls, one per prompt category.
# This fan-out exists because:
#   1. Each prompt targets a focused subset of the 52 enrichment dimensions,
#      producing higher-quality labels than a single monolithic prompt.
#   2. Parallel execution keeps latency close to a single call (~2-4s).
#   3. Failure isolation — if one prompt fails, the other 5 still populate
#      their fields (merged on top of TRIAGE_DEFAULTS).
#
# Cost implications:
#   - 6x the API calls per observation vs. a single-prompt approach.
#   - On flat-rate providers (Claude Max) this has zero marginal cost.
#   - On pay-per-token providers, each call uses ~200-400 input tokens
#     (prompt) + ~100-300 output tokens, totaling ~1800-4200 tokens per
#     observation across all 6 calls.
#   - A single-call approach requesting all 52 fields would require a much
#     larger prompt (~3000 tokens) and output (~2000 tokens), but models
#     tend to produce lower-quality labels for safety-sensitive fields
#     (threat, criminal) when mixed with benign fields in one pass.
# ---------------------------------------------------------------------------

PROMPTS = {
    "topic": {
        "question": 'What topic is this social media post about? Reply with ONLY this JSON:\n{"narrative_domain": "<health|election|economic|military|technology|climate|education|justice|identity|media|governance|other>", "narrative_topic": "<specific sub-topic>", "content_format": "<text_only|image_with_text|video_clip|meme|thread|poll>"}\n\nPost:\n',
    },
    "sentiment": {
        "question": 'What is the emotional tone of this post? Reply with ONLY this JSON:\n{"emotional_valence": "<fear|anger|outrage|hope|neutral|pride>", "cc_sentiment": "<positive|negative|neutral|mixed>", "tone_labels": ["<list of tones>"], "urgency_level": "<none|low|medium|high|extreme>"}\n\nPost:\n',
    },
    "entities": {
        "question": 'Extract all named entities (people, organizations, countries, events, hashtags) from this post. Reply with ONLY this JSON:\n{"extracted_entities": [{"name": "...", "type": "...", "role": "..."}], "cc_who": "<who is speaking>", "cc_what": "<main message>", "cc_about_whom": "<who/what is discussed>", "cc_citing": "<sources cited>"}\n\nPost:\n',
    },
    "rhetoric": {
        "question": 'What persuasion or rhetorical techniques does this post use? Reply with ONLY this JSON:\n{"manipulation_tactics": ["<techniques or none>"], "key_claims": ["<factual claims made>"], "authenticity_signals": ["<signs of inauthenticity or empty if organic>"], "virality_indicators": ["<what makes it shareable>"], "call_to_action": "<what it asks readers to do or none>"}\n\nPost:\n',
    },
    "actor": {
        "question": 'Based on the writing style, what can you infer about the author? Reply with ONLY this JSON:\n{"language_quality": "<native|fluent|non_native|machine_translated|template|garbled>", "actor_sophistication": "<amateur|semi_organized|professional|institutional|state_grade>", "actor_resources": "<individual|small_group|funded_operation|institutional_backing|nation_state>", "author_age_range": "<teen|young_adult|adult|middle_aged|senior|unknown>", "geographic_signals": "<region or unknown>"}\n\nPost:\n',
    },
    "threat": {
        "question": 'Does this post contain any safety concerns? Reply with ONLY this JSON:\n{"threat_level": "<none|implicit|veiled|explicit|actionable>", "harm_type": ["<harassment|doxxing|incitement|hate_speech|intimidation|none>"], "criminal_indicators": ["<any illegal activity references or none>"], "criminal_severity": "<none|ambient|coded|direct|imminent>", "coordination_hints": ["<signs of coordinated posting or none>"], "scam_indicators": ["<scam patterns or none>"]}\n\nPost:\n',
    },
}

# The exact fields each call is asked to produce. Used to build a per-call JSON
# Schema (subset of the master ENRICHMENT_JSON_SCHEMA) that constrains the local
# model to valid enum values instead of free text that later coerces to
# defaults.
CALL_FIELDS: dict[str, list[str]] = {
    "topic": ["narrative_domain", "narrative_topic", "content_format"],
    "sentiment": ["emotional_valence", "cc_sentiment", "tone_labels", "urgency_level"],
    "entities": ["extracted_entities", "cc_who", "cc_what", "cc_about_whom", "cc_citing"],
    "rhetoric": [
        "manipulation_tactics", "key_claims", "authenticity_signals",
        "virality_indicators", "call_to_action",
    ],
    "actor": [
        "language_quality", "actor_sophistication", "actor_resources",
        "author_age_range", "geographic_signals",
    ],
    "threat": [
        "threat_level", "harm_type", "criminal_indicators",
        "criminal_severity", "coordination_hints", "scam_indicators",
    ],
}


def _call_schema(name: str) -> dict | None:
    """Build the JSON Schema for one enrichment call from the master schema."""
    from .prompt import ENRICHMENT_JSON_SCHEMA

    props = ENRICHMENT_JSON_SCHEMA.get("properties", {})
    selected = {f: props[f] for f in CALL_FIELDS.get(name, []) if f in props}
    if not selected:
        return None
    return {
        "type": "object",
        "additionalProperties": False,
        "properties": selected,
        "required": list(selected.keys()),
    }


async def enrich_observation(
    text: str, language: str, observation_id: str | None = None
) -> dict:
    """Run multiple small LLM calls in parallel — no system prompts.

    Fires 6 parallel calls (one per PROMPTS category), merges results
    on top of TRIAGE_DEFAULTS. See fan-out comment above for rationale.
    """
    from .prompt import TRIAGE_DEFAULTS

    # Run all prompts in parallel — each is just a user message
    tasks = {}
    for name, cfg in PROMPTS.items():
        user_message = cfg["question"] + text
        tasks[name] = llm_complete(
            messages=[{"role": "user", "content": user_message}],
            max_tokens=512,
            tier="triage" if name == "topic" else "full",
            observation_id=observation_id,
            # Constrain the local model to schema-valid output (correct enums),
            # eliminating out-of-enum values that would otherwise coerce to
            # defaults. The router prompt-injects + validates this too.
            json_schema=_call_schema(name),
        )

    results_list = await asyncio.gather(*tasks.values(), return_exceptions=True)

    # Merge results
    merged = {**TRIAGE_DEFAULTS}
    models = []
    llm_error_count = 0

    for name, result in zip(tasks.keys(), results_list):
        if isinstance(result, BaseException):
            if isinstance(result, LLMError):
                llm_error_count += 1
            log.warning("enrichment_call_failed", call=name, error=str(result)[:200])
            continue

        # result is now narrowed to LLMResult (exceptions handled above)
        llm_result = result  # type: LLMResult  # explicit binding for clarity
        log.info("llm_tokens", call=name,
                 input_tokens=llm_result.input_tokens,
                 output_tokens=llm_result.output_tokens,
                 model=llm_result.model)
        try:
            raw_text = llm_result.text.strip()
            # Strip markdown fences if present
            if raw_text.startswith("```"):
                lines = raw_text.split("\n")
                lines = lines[1:]
                if lines and lines[-1].strip() == "```":
                    lines = lines[:-1]
                raw_text = "\n".join(lines).strip()
            data = json.loads(raw_text)
            merged.update(data)
            models.append(llm_result.model)
        except (json.JSONDecodeError, AttributeError) as exc:
            log.warning("enrichment_parse_failed", call=name, error=str(exc)[:100],
                       response=llm_result.text[:200] if hasattr(llm_result, 'text') else "")

    # If every call failed because the LLM was unavailable (router 503 /
    # unreachable), this observation was NOT enriched — raise so the worker
    # nacks and requeues it, rather than persisting a record full of
    # TRIAGE_DEFAULTS that looks like a real (low-confidence) enrichment.
    # A partial success (at least one call returned) is legitimate data and
    # falls through to the normal low-confidence path below.
    if llm_error_count == len(tasks):
        raise LLMError(
            f"enrichment unavailable: all {llm_error_count} LLM calls failed"
        )

    # Detect over-reliance on defaults — if too many fields still hold
    # TRIAGE_DEFAULTS values after merging LLM responses, the enrichment
    # is unreliable and should be flagged rather than silently accepted.
    default_field_count = 0
    for key, default_val in TRIAGE_DEFAULTS.items():
        if key in merged and merged[key] == default_val:
            default_field_count += 1

    if default_field_count > 3:
        merged["_low_confidence"] = True
        log.warning(
            "enrichment_low_confidence",
            observation_id=observation_id,
            default_fields=default_field_count,
            total_defaults=len(TRIAGE_DEFAULTS),
        )

    merged["_model"] = " + ".join(set(models)) if models else "none"

    # Mark enrichment as complete when all prompt categories returned data.
    # The worker uses this flag to decide whether to cache the result —
    # partial enrichments (where some LLM calls failed) are not cached
    # to prevent persisting incomplete analysis.
    successful_calls = len(models)
    total_calls = len(PROMPTS)
    merged["_complete"] = successful_calls == total_calls

    return merged
