# SPDX-License-Identifier: AGPL-3.0-only
"""Provider factory — auto-discovers available LLM providers from environment.

Each provider is a plug-and-play module. To add a new provider:
1. If OpenAI-compatible: add a new env-var block below.
2. If different API format: create a new provider class, then add a block here.

Discovered providers are assembled into a ``ProviderPool`` that handles
rotation, circuit breaking, and two-pass enrichment.
"""
from __future__ import annotations

import os

import structlog

from .pool import ProviderPool
from .provider import LLMProviderError

log = structlog.get_logger()


def create_pool() -> ProviderPool:
    """Build a provider pool from environment configuration.

    Raises ``LLMProviderError`` if no providers are available.
    """
    pool = ProviderPool()

    _try_claude_proxy(pool)
    _try_openai_direct(pool)
    _try_ollama(pool)

    if pool.is_empty:
        raise LLMProviderError(
            "No LLM providers configured. Set at least one of: "
            "CLAUDE_PROXY_URL, OPENAI_DIRECT_API_KEY, OLLAMA_BASE_URL"
        )

    log.info("llm_pool_ready", label=pool.label)
    return pool


# ── Provider discovery blocks ────────────────────────────────────────────
# Each block checks for its env vars and adds to the pool if available.
# Add new providers here as needed.


def _try_claude_proxy(pool: ProviderPool) -> None:
    """Claude Max proxy — OpenAI-compatible, unlimited via subscription."""
    url = os.environ.get("CLAUDE_PROXY_URL", "")
    if not url:
        return

    # Health check — verify proxy is reachable before registering
    health_url = url.rstrip("/").rsplit("/v1", 1)[0] + "/health"
    try:
        import urllib.request
        resp = urllib.request.urlopen(health_url, timeout=5)
        if resp.status != 200:
            log.warning("claude_proxy_unhealthy", url=health_url, status=resp.status)
            return
        log.info("claude_proxy_health_ok", url=health_url)
    except Exception as exc:
        log.warning("claude_proxy_unreachable", url=health_url, error=str(exc))
        return

    from .openai_provider import OpenAICompatibleProvider

    sonnet = OpenAICompatibleProvider(
        name="claude/sonnet-4",
        api_key="not-needed",
        model="claude-sonnet-4",
        base_url=url,
    )
    opus = OpenAICompatibleProvider(
        name="claude/opus-4",
        api_key="not-needed",
        model="claude-opus-4",
        base_url=url,
    )

    # Triage: Sonnet (primary, via llm-router with schema enforcement)
    pool.add(sonnet, tier="triage", max_tokens=512)
    pool.add(sonnet, tier="triage", max_tokens=512)
    # Full: Sonnet + Opus rotation
    pool.add(sonnet, tier="full", max_tokens=2048)
    pool.add(sonnet, tier="full", max_tokens=2048)
    pool.add(opus, tier="full", max_tokens=4096)

    log.info("provider_registered", provider="claude_proxy", url=url)


def _try_openai_direct(pool: ProviderPool) -> None:
    """OpenAI direct API — used only as fallback. Embeddings handled separately."""
    key = os.environ.get("OPENAI_DIRECT_API_KEY", "")
    if not key:
        return

    # OpenAI is fallback only — Claude via llm-router is primary for both tiers.
    # Keep one slot per tier as last-resort if Claude circuit-breakers open.
    from .openai_provider import OpenAICompatibleProvider

    nano = OpenAICompatibleProvider(
        name="openai/gpt-4.1-nano",
        api_key=key,
        model="gpt-4.1-nano",
    )
    mini = OpenAICompatibleProvider(
        name="openai/gpt-4.1-mini",
        api_key=key,
        model="gpt-4.1-mini",
    )

    pool.add(nano, tier="triage", max_tokens=512)
    pool.add(mini, tier="full", max_tokens=2048)

    log.info("provider_registered", provider="openai_direct", role="fallback")


def _try_ollama(pool: ProviderPool) -> None:
    """Ollama — local inference for development or air-gapped deployments."""
    url = os.environ.get("OLLAMA_BASE_URL", "")
    if not url:
        return

    model = os.environ.get("OLLAMA_MODEL", "llama3.1:8b")

    from .ollama_provider import OllamaProvider

    provider = OllamaProvider(base_url=url, model=model)
    pool.add(provider, tier="both", max_tokens=2048)

    log.info("provider_registered", provider="ollama", model=model, url=url)
