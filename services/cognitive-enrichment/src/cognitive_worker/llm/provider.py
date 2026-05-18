# SPDX-License-Identifier: AGPL-3.0-only
"""Abstract LLM provider interface for cognitive enrichment."""
from __future__ import annotations

import abc


class LLMProvider(abc.ABC):
    """Contract for LLM backends used by the CognitiveWorker."""

    @abc.abstractmethod
    async def enrich(self, text: str, language: str) -> dict:
        """Send *text* to the LLM and return the structured enrichment dict.

        The returned dict must conform to the CognitiveEnrichment schema.
        Raises ``LLMProviderError`` on transient or permanent failures.
        """

    @abc.abstractmethod
    async def close(self) -> None:
        """Release any resources held by the provider."""


class LLMProviderError(Exception):
    """Raised when an LLM call fails (timeout, rate-limit, bad response)."""
