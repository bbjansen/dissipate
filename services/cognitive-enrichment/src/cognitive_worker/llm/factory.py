# SPDX-License-Identifier: AGPL-3.0-only
"""Factory for selecting the LLM provider from environment config."""
from __future__ import annotations

import os

import structlog

from .provider import LLMProvider, LLMProviderError

log = structlog.get_logger()


def create_provider() -> LLMProvider:
    """Instantiate the configured LLM provider.

    Selection logic (first match wins):
    1. If ``ANTHROPIC_API_KEY`` is set → AnthropicProvider (Claude Haiku).
    2. If ``OPENAI_API_KEY`` is set → OpenAICompatibleProvider.
       Works with OpenAI, Groq, Cerebras, OpenRouter, etc. via ``OPENAI_BASE_URL``.
    3. If ``OLLAMA_BASE_URL`` is set → OllamaProvider (local inference).
    4. Otherwise raise ``LLMProviderError``.
    """
    if os.environ.get("ANTHROPIC_API_KEY"):
        from .anthropic_provider import AnthropicProvider

        log.info("llm_provider_selected", provider="anthropic")
        return AnthropicProvider()

    if os.environ.get("OPENAI_API_KEY"):
        from .openai_provider import OpenAICompatibleProvider

        log.info("llm_provider_selected", provider="openai_compatible")
        return OpenAICompatibleProvider()

    if os.environ.get("OLLAMA_BASE_URL"):
        from .ollama_provider import OllamaProvider

        log.info("llm_provider_selected", provider="ollama")
        return OllamaProvider()

    raise LLMProviderError(
        "No LLM provider configured. "
        "Set ANTHROPIC_API_KEY, OPENAI_API_KEY, or OLLAMA_BASE_URL."
    )
