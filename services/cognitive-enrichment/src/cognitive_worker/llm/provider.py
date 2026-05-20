# SPDX-License-Identifier: AGPL-3.0-only
"""Abstract LLM provider interface for cognitive enrichment."""
from __future__ import annotations

import abc
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .pricing import LLMResult


class LLMProvider(abc.ABC):
    """Single LLM endpoint that can make chat completion calls.

    Implementations wrap a specific API (OpenAI-compatible, Ollama, etc.).
    To add a new provider: subclass this, implement ``complete()`` and
    ``close()``, then register it in ``factory.py``.
    """

    @property
    @abc.abstractmethod
    def name(self) -> str:
        """Human-readable label, e.g. ``claude/sonnet-4`` or ``ollama/llama3``."""

    @abc.abstractmethod
    async def complete(
        self,
        messages: list[dict],
        max_tokens: int = 1024,
        temperature: float = 0.1,
        json_mode: bool = True,
        json_schema: dict | None = None,
    ) -> "LLMResult":
        """Send messages and return structured result with token usage.

        When ``json_schema`` is provided, the provider MUST use strict
        structured output (constrained decoding) to guarantee schema
        compliance. Falls back to ``json_mode=True`` if the endpoint
        doesn't support schema enforcement.

        Raises ``LLMProviderError`` on failure.
        """

    @abc.abstractmethod
    async def close(self) -> None:
        """Release resources held by this provider."""


class LLMProviderError(Exception):
    """Raised when an LLM call fails (timeout, rate-limit, bad response, auth)."""
