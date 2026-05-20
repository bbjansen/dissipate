# SPDX-License-Identifier: AGPL-3.0-only
"""Generic OpenAI-compatible LLM provider.

Works with any API that speaks the OpenAI chat completions protocol:
Claude Max proxy, OpenAI direct, or any other compatible endpoint.

To add a new brand: instantiate with the appropriate base_url, api_key,
and model — no code changes required.
"""
from __future__ import annotations

from openai import AsyncOpenAI

from .provider import LLMProvider, LLMProviderError
from .pricing import LLMResult


class OpenAICompatibleProvider(LLMProvider):
    """Single OpenAI-compatible endpoint."""

    def __init__(
        self,
        *,
        name: str,
        api_key: str,
        model: str,
        base_url: str | None = None,
        supports_structured_output: bool = True,
    ) -> None:
        self._name = name
        self._model = model
        self._supports_structured_output = supports_structured_output
        kwargs: dict = {"api_key": api_key}
        if base_url:
            kwargs["base_url"] = base_url
        self._client = AsyncOpenAI(**kwargs)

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
        try:
            kwargs: dict = {
                "model": self._model,
                "max_tokens": max_tokens,
                "temperature": temperature,
                "messages": messages,
            }
            if json_schema and self._supports_structured_output:
                # Strict structured output — constrained decoding guarantees
                # the response adheres to the schema. Zero parse failures.
                kwargs["response_format"] = {
                    "type": "json_schema",
                    "json_schema": {
                        "name": "enrichment_result",
                        "strict": True,
                        "schema": json_schema,
                    },
                }
            elif json_mode:
                kwargs["response_format"] = {"type": "json_object"}

            resp = await self._client.chat.completions.create(**kwargs)
            text = (resp.choices[0].message.content or "").strip()
            usage = resp.usage
            return LLMResult(
                text=text,
                input_tokens=usage.prompt_tokens if usage else 0,
                output_tokens=usage.completion_tokens if usage else 0,
                model=resp.model or self._model,
            )
        except Exception as exc:
            raise LLMProviderError(f"[{self._name}] {exc}") from exc

    async def close(self) -> None:
        await self._client.close()
