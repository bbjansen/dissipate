# SPDX-License-Identifier: AGPL-3.0-only
"""Factory for selecting the LLM provider from environment config."""
from __future__ import annotations

import os

import structlog

from .provider import LLMProvider, LLMProviderError

log = structlog.get_logger()


def create_provider() -> LLMProvider:
    """Instantiate the configured LLM provider.

    Selection logic:
    - If ``ANTHROPIC_API_KEY`` is set, use AnthropicProvider.
    - Else if ``OLLAMA_BASE_URL`` is set, use OllamaProvider.
    - Otherwise raise ``LLMProviderError``.
    """
    if os.environ.get("ANTHROPIC_API_KEY"):
        from .anthropic_provider import AnthropicProvider

        log.info("llm_provider_selected", provider="anthropic")
        return AnthropicProvider()

    if os.environ.get("OLLAMA_BASE_URL"):
        from .ollama_provider import OllamaProvider

        log.info("llm_provider_selected", provider="ollama")
        return OllamaProvider()

    raise LLMProviderError(
        "No LLM provider configured. Set ANTHROPIC_API_KEY or OLLAMA_BASE_URL."
    )
