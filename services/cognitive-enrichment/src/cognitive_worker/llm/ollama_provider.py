# SPDX-License-Identifier: AGPL-3.0-only
"""Ollama provider via httpx for local/self-hosted models."""
from __future__ import annotations

import json
import os

import httpx
import structlog

from .provider import LLMProvider, LLMProviderError
from ..prompt import build_prompt, ENRICHMENT_JSON_SCHEMA

log = structlog.get_logger()


class OllamaProvider(LLMProvider):
    """Calls a local Ollama instance for cognitive enrichment."""

    def __init__(self) -> None:
        self._base_url = os.environ.get(
            "OLLAMA_BASE_URL", "http://localhost:11434"
        )
        self._model = os.environ.get("OLLAMA_MODEL", "llama3.1:8b")
        self._client = httpx.AsyncClient(timeout=120.0)

    async def enrich(self, text: str, language: str) -> dict:
        prompt = build_prompt(text, language)
        payload = {
            "model": self._model,
            "prompt": (
                "You are a disinformation analysis system. "
                "Respond ONLY with valid JSON matching the provided schema. "
                "Do not include any other text.\n\n"
                f"{prompt}"
            ),
            "stream": False,
            "format": "json",
        }

        try:
            resp = await self._client.post(
                f"{self._base_url}/api/generate",
                json=payload,
            )
            resp.raise_for_status()
        except httpx.HTTPError as exc:
            raise LLMProviderError(f"Ollama API call failed: {exc}") from exc

        body = resp.json()
        raw = body.get("response", "").strip()
        return self._parse_response(raw)

    async def close(self) -> None:
        await self._client.aclose()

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
