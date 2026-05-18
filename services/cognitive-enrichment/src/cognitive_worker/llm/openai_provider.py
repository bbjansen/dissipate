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
        # Tier 1: free model router for high-volume observation enrichment
        self._model = "openrouter/auto"
        self._client = AsyncOpenAI(api_key=api_key, base_url=base_url)

        provider_label = "openai"
        if base_url:
            if "groq" in base_url:
                provider_label = "groq"
            elif "cerebras" in base_url:
                provider_label = "cerebras"
            elif "openrouter" in base_url:
                provider_label = "openrouter"
            else:
                provider_label = base_url.rstrip("/").rsplit("/", 1)[-1]
        self._provider_label = provider_label

        log.info(
            "llm_provider_init",
            provider=self._provider_label,
            model=self._model,
            base_url=base_url or "https://api.openai.com/v1",
        )

    @property
    def label(self) -> str:
        return f"OpenAICompatible({self._provider_label}/{self._model})"

    async def enrich(self, text: str, language: str) -> dict:
        if self._disabled:
            return {
                # Core
                "narrative_category": "other",
                "emotional_valence": "neutral",
                "cc_sentiment": "neutral",
                "tone_labels": ["informational"],
                "authenticity_signals": [],
                "key_claims": [],
                "cc_who": "", "cc_what": "", "cc_about_whom": "", "cc_citing": "",
                # Manipulation & Scam
                "manipulation_tactics": ["none"],
                "scam_indicators": ["none"],
                "urgency_level": "none",
                # Threat & Harm
                "threat_level": "none",
                "harm_type": ["none"],
                # Language
                "language_quality": "native",
                "linguistic_markers": ["none"],
                # Narrative & Targeting
                "narrative_sub": "none",
                "target_demographic": "general",
                "call_to_action": "none",
                # Actor
                "threat_actor_type": "none",
                # Credibility
                "source_credibility": "no_source",
                "coordination_hints": ["none"],
                "claim_verifiability": "not_applicable",
            }

        prompt = build_prompt(text, language)
        try:
            response = await self._client.chat.completions.create(
                model=self._model,
                max_tokens=1024,
                temperature=0.1,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are a disinformation analysis system. "
                            "Respond ONLY with valid JSON matching the provided schema. "
                            "Do not include any other text."
                        ),
                    },
                    {"role": "user", "content": prompt},
                ],
                response_format={"type": "json_object"},
            )
        except Exception as exc:
            raise LLMProviderError(
                f"OpenAI-compatible API call failed ({self._provider_label}): {exc}"
            ) from exc

        raw = (response.choices[0].message.content or "").strip()
        return self._parse_response(raw)

    async def close(self) -> None:
        if self._client:
            await self._client.close()

    @staticmethod
    def _parse_response(raw: str) -> dict:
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

        required = set(ENRICHMENT_JSON_SCHEMA["required"])
        missing = required - set(data.keys())
        if missing:
            raise LLMProviderError(f"LLM response missing keys: {missing}")

        return data
