# SPDX-License-Identifier: AGPL-3.0-only
"""Async token-bucket rate limiter + concurrency semaphore for LLM calls.

Prevents overwhelming local Ollama (OOM / laptop crash) and respects
cloud provider rate limits (e.g. Groq free tier = 30 RPM).

Usage:
    limiter = LLMRateLimiter(max_rpm=28, max_concurrent=2)
    async with limiter:
        result = await provider.enrich(text, language)
"""
from __future__ import annotations

import asyncio
import os
import time

import structlog

log = structlog.get_logger()

# Defaults: generous enough for cloud APIs, safe for local Ollama
DEFAULT_MAX_RPM = 0        # 0 = unlimited (cloud with high limits)
DEFAULT_MAX_CONCURRENT = 3  # caps parallel Ollama inferences


class LLMRateLimiter:
    """Combined token-bucket (RPM) + semaphore (concurrency) limiter."""

    def __init__(
        self,
        max_rpm: int | None = None,
        max_concurrent: int | None = None,
    ) -> None:
        self._max_rpm = max_rpm if max_rpm is not None else int(
            os.environ.get("LLM_MAX_RPM", str(DEFAULT_MAX_RPM))
        )
        self._max_concurrent = max_concurrent if max_concurrent is not None else int(
            os.environ.get("LLM_MAX_CONCURRENT", str(DEFAULT_MAX_CONCURRENT))
        )

        # Concurrency semaphore — always active
        self._semaphore = asyncio.Semaphore(self._max_concurrent)

        # Token bucket state — only active when max_rpm > 0
        self._tokens: float = float(self._max_rpm) if self._max_rpm > 0 else 0
        self._last_refill = time.monotonic()
        self._lock = asyncio.Lock()

        log.info(
            "rate_limiter_init",
            max_rpm=self._max_rpm or "unlimited",
            max_concurrent=self._max_concurrent,
        )

    async def acquire(self) -> None:
        """Wait until both rate limit and concurrency allow a request."""
        # RPM gate
        if self._max_rpm > 0:
            while True:
                async with self._lock:
                    self._refill()
                    if self._tokens >= 1.0:
                        self._tokens -= 1.0
                        break
                # Sleep proportional to how long until next token
                sleep_time = 60.0 / self._max_rpm
                await asyncio.sleep(sleep_time)

        # Concurrency gate
        await self._semaphore.acquire()

    def release(self) -> None:
        """Release the concurrency slot."""
        self._semaphore.release()

    def _refill(self) -> None:
        """Refill tokens based on elapsed time."""
        now = time.monotonic()
        elapsed = now - self._last_refill
        self._last_refill = now
        # Add tokens: max_rpm tokens per 60 seconds
        self._tokens = min(
            float(self._max_rpm),
            self._tokens + elapsed * (self._max_rpm / 60.0),
        )

    async def __aenter__(self) -> LLMRateLimiter:
        await self.acquire()
        return self

    async def __aexit__(self, *exc: object) -> None:
        self.release()
