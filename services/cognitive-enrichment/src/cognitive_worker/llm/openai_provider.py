# SPDX-License-Identifier: AGPL-3.0-only
"""OpenAI-compatible provider for cognitive enrichment.

Works with any API that implements the OpenAI chat completions interface:
OpenAI, Groq, Cerebras, OpenRouter, vLLM, LM Studio, etc.
Configure via OPENAI_API_KEY, OPENAI_BASE_URL, and OPENAI_MODEL.
"""
from __future__ import annotations

import json
import os

import structlog
from openai import AsyncOpenAI

from .provider import LLMProvider, LLMProviderError
from ..prompt import build_prompt, ENRICHMENT_JSON_SCHEMA

log = structlog.get_logger()


class OpenAICompatibleProvider(LLMProvider):
    """Calls any OpenAI-compatible API for cognitive enrichment."""

    def __init__(self) -> None:
        api_key = os.environ.get("OPENAI_API_KEY", "")
        if not api_key:
            raise LLMProviderError("OPENAI_API_KEY not set")

        base_url = os.environ.get("OPENAI_BASE_URL") or None
        if not base_url:
            log.warning(
                "llm_provider_disabled",
                reason="OPENAI_BASE_URL not set — cognitive enrichment will return empty results",
            )
            self._disabled = True
            self._model = os.environ.get("OPENAI_MODEL", "gpt-4.1-nano")
            self._client = None
            self._provider_label = "disabled"
            return

        self._disabled = False
        self._triage_model = "openrouter/auto"                    # Free: triage pass
        self._full_model = "meta-llama/llama-3.3-70b-instruct"   # Paid: full enrichment
        self._client = AsyncOpenAI(api_key=api_key, base_url=base_url)
        self._provider_label = "openrouter"

        log.info(
            "llm_provider_init",
            triage_model=self._triage_model,
            full_model=self._full_model,
            base_url=base_url,
        )

    @property
    def label(self) -> str:
        return f"OpenRouter(triage={self._triage_model}, full={self._full_model})"

    async def enrich(self, text: str, language: str) -> dict:
        """Two-pass enrichment: free triage → paid full (if interesting)."""
        from .provider import LLMProviderError
        from ..prompt import (
            build_triage_prompt, build_prompt, TRIAGE_FIELDS,
            TRIAGE_DEFAULTS, is_triage_interesting,
        )

        if self._disabled:
            return {**TRIAGE_DEFAULTS, "narrative_category": "other",
                    "manipulation_tactics": ["none"], "coordination_hints": ["none"],
                    "key_claims": [], "authenticity_signals": [],
                    "language_quality": "native"}

        sys_msg = "You are a disinformation analysis system. Respond ONLY with valid JSON. No other text."

        # Pass 1: Free triage (6 key fields) — retry once on failure
        triage_prompt = build_triage_prompt(text, language)
        triage = None
        last_err = None
        for attempt in range(2):
            try:
                triage_resp = await self._client.chat.completions.create(
                    model=self._triage_model,
                    max_tokens=512,
                    temperature=0.1 + (attempt * 0.1),
                    messages=[
                        {"role": "system", "content": sys_msg},
                        {"role": "user", "content": triage_prompt},
                    ],
                    response_format={"type": "json_object"},
                )
                triage_raw = (triage_resp.choices[0].message.content or "").strip()
                triage = self._parse_response(triage_raw, required_keys=TRIAGE_FIELDS)
                break
            except Exception as exc:
                last_err = exc
                if attempt == 0:
                    log.debug("triage_retry", error=str(exc))
        if triage is None:
            raise LLMProviderError(
                f"Triage failed after 2 attempts ({self._provider_label}): {last_err}"
            )

        # If triage shows nothing interesting → return with defaults, skip paid call
        if not is_triage_interesting(triage):
            result = {**TRIAGE_DEFAULTS}
            result.update(triage)
            return result

        # Pass 2: Paid full enrichment (26 fields + entities)
        full_prompt = build_prompt(text, language)
        try:
            full_resp = await self._client.chat.completions.create(
                model=self._full_model,
                max_tokens=1024,
                temperature=0.1,
                messages=[
                    {"role": "system", "content": sys_msg},
                    {"role": "user", "content": full_prompt},
                ],
                response_format={"type": "json_object"},
            )
            full_raw = (full_resp.choices[0].message.content or "").strip()
            full = self._parse_response(full_raw, required_keys=set())  # Don't reject on missing keys
            # Merge: triage defaults → triage result → full result (full wins)
            result = {**TRIAGE_DEFAULTS}
            result.update(triage)
            result.update(full)
            return result
        except Exception as exc:
            # If paid call fails, still return triage results with defaults
            log.warning("full_enrichment_failed_using_triage", error=str(exc))
            result = {**TRIAGE_DEFAULTS}
            result.update(triage)
            return result

    async def close(self) -> None:
        if self._client:
            await self._client.close()

    @staticmethod
    def _parse_response(raw: str, required_keys: set[str] | None = None) -> dict:
        if raw.startswith("```"):
            lines = raw.split("\n")
            lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            raw = "\n".join(lines)

        try:
            data = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise LLMProviderError(f"LLM returned invalid JSON: {exc}") from exc

        check = required_keys or set(ENRICHMENT_JSON_SCHEMA["required"])
        missing = check - set(data.keys())
        if missing:
            raise LLMProviderError(f"LLM response missing keys: {missing}")

        return data
