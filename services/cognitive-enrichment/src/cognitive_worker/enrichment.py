# SPDX-License-Identifier: AGPL-3.0-only
"""LLM enrichment orchestration — two-pass triage + full analysis."""
from __future__ import annotations

import json

import structlog

from .llm_client import complete as llm_complete, LLMError

log = structlog.get_logger()


async def enrich_observation(
    text: str, language: str, observation_id: str | None = None
) -> dict:
    """Two-pass enrichment via LLM router."""
    from .prompt import (
        build_triage_prompt, build_prompt,
        TRIAGE_SYSTEM_MSG, FULL_SYSTEM_MSG,
        ENRICHMENT_JSON_SCHEMA, TRIAGE_FIELDS, TRIAGE_DEFAULTS,
        is_triage_interesting,
    )

    # Build triage schema (subset)
    triage_schema = {
        "type": "object",
        "additionalProperties": False,
        "required": sorted(TRIAGE_FIELDS),
        "properties": {
            k: v for k, v in ENRICHMENT_JSON_SCHEMA["properties"].items()
            if k in TRIAGE_FIELDS
        },
    }

    # Pass 1: Triage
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

    # Pass 2: Full enrichment
    full_prompt = build_prompt(text, language)
    try:
        full_result = await llm_complete(
            messages=[
                {"role": "system", "content": FULL_SYSTEM_MSG},
                {"role": "user", "content": full_prompt},
            ],
            max_tokens=2048,
            json_schema=ENRICHMENT_JSON_SCHEMA,
            tier="full",
            observation_id=observation_id,
        )
    except LLMError:
        # Full failed — return triage with defaults
        log.warning("full_enrichment_failed_using_triage")
        result = {**TRIAGE_DEFAULTS}
        result.update(triage)
        result["_model"] = triage_result.model + " (triage-only)"
        return result

    full = json.loads(full_result.text)
    result = {**TRIAGE_DEFAULTS}
    result.update(triage)
    result.update(full)
    result["_model"] = full_result.model
    return result
