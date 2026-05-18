# SPDX-License-Identifier: AGPL-3.0-only
"""Claude Haiku provider via the ``anthropic`` SDK."""
from __future__ import annotations

import json
import os

import structlog
from anthropic import AsyncAnthropic

from .provider import LLMProvider, LLMProviderError
from ..prompt import build_prompt, ENRICHMENT_JSON_SCHEMA

log = structlog.get_logger()


class AnthropicProvider(LLMProvider):
    """Calls Claude Haiku for cognitive enrichment."""

    def __init__(self) -> None:
        api_key = os.environ.get("ANTHROPIC_API_KEY", "")
        if not api_key:
            raise LLMProviderError("ANTHROPIC_API_KEY not set")
        self._client = AsyncAnthropic(api_key=api_key)
        self._model = os.environ.get("ANTHROPIC_MODEL", "claude-haiku-4-20250414")

    async def enrich(self, text: str, language: str) -> dict:
        prompt = build_prompt(text, language)
        try:
            response = await self._client.messages.create(
                model=self._model,
                max_tokens=1024,
                messages=[{"role": "user", "content": prompt}],
                system=(
                    "You are a disinformation analysis system. "
                    "Respond ONLY with valid JSON matching the provided schema. "
                    "Do not include any other text."
                ),
            )
        except Exception as exc:
            raise LLMProviderError(f"Anthropic API call failed: {exc}") from exc

        raw_text = response.content[0].text.strip()
        return self._parse_response(raw_text)

    async def close(self) -> None:
        await self._client.close()

    @staticmethod
    def _parse_response(raw: str) -> dict:
        # Strip markdown fences if present
        if raw.startswith("```"):
            lines = raw.split("\n")
            lines = lines[1:]  # drop opening fence
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            raw = "\n".join(lines)

        try:
            data = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise LLMProviderError(f"LLM returned invalid JSON: {exc}") from exc

        # Validate required keys
        required = set(ENRICHMENT_JSON_SCHEMA["required"])
        missing = required - set(data.keys())
        if missing:
            raise LLMProviderError(f"LLM response missing keys: {missing}")

        return data
