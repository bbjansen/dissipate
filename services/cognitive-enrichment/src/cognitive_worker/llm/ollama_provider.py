# SPDX-License-Identifier: AGPL-3.0-only
"""Ollama provider for local/self-hosted models."""
from __future__ import annotations

import httpx

from .provider import LLMProvider, LLMProviderError
from .pricing import LLMResult


class OllamaProvider(LLMProvider):
    """Single Ollama endpoint for local inference."""

    def __init__(
        self,
        *,
        name: str | None = None,
        base_url: str = "http://localhost:11434",
        model: str = "llama3.1:8b",
    ) -> None:
        self._name = name or f"ollama/{model}"
        self._base_url = base_url.rstrip("/")
        self._model = model
        self._client = httpx.AsyncClient(timeout=120.0)

    @property
    def name(self) -> str:
        return self._name

    async def complete(
        self,
        messages: list[dict],
        max_tokens: int = 1024,
        temperature: float = 0.1,
        json_mode: bool = True,
        json_schema: dict | None = None,
    ) -> LLMResult:
        # Ollama uses a prompt-based API; flatten messages
        prompt = "\n\n".join(
            f"{'System' if m['role'] == 'system' else 'User'}: {m['content']}"
            for m in messages
        )
        payload: dict = {
            "model": self._model,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
            },
        }
        if json_schema:
            # Ollama 0.5+ supports schema-constrained JSON output
            payload["format"] = json_schema
        elif json_mode:
            payload["format"] = "json"

        try:
            resp = await self._client.post(
                f"{self._base_url}/api/generate",
                json=payload,
            )
            resp.raise_for_status()
        except httpx.HTTPError as exc:
            raise LLMProviderError(f"[{self._name}] {exc}") from exc

        body = resp.json()
        return LLMResult(
            text=body.get("response", "").strip(),
            input_tokens=body.get("prompt_eval_count", 0),
            output_tokens=body.get("eval_count", 0),
            model=self._model,
        )

    async def close(self) -> None:
        await self._client.aclose()
