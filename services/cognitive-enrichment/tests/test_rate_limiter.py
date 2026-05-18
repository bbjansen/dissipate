# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for the LLM rate limiter — token bucket + concurrency semaphore."""
from __future__ import annotations

import asyncio
import time

import pytest

from cognitive_worker.rate_limiter import LLMRateLimiter


class TestRateLimiterInit:
    def test_defaults_from_env(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("LLM_MAX_RPM", raising=False)
        monkeypatch.delenv("LLM_MAX_CONCURRENT", raising=False)
        limiter = LLMRateLimiter()
        assert limiter._max_rpm == 0  # unlimited
        assert limiter._max_concurrent == 3

    def test_env_override(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("LLM_MAX_RPM", "28")
        monkeypatch.setenv("LLM_MAX_CONCURRENT", "1")
        limiter = LLMRateLimiter()
        assert limiter._max_rpm == 28
        assert limiter._max_concurrent == 1

    def test_explicit_args_override_env(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("LLM_MAX_RPM", "100")
        limiter = LLMRateLimiter(max_rpm=10, max_concurrent=2)
        assert limiter._max_rpm == 10
        assert limiter._max_concurrent == 2


class TestConcurrencySemaphore:
    @pytest.mark.asyncio
    async def test_limits_concurrent_access(self) -> None:
        limiter = LLMRateLimiter(max_rpm=0, max_concurrent=2)
        active = 0
        max_active = 0

        async def task() -> None:
            nonlocal active, max_active
            async with limiter:
                active += 1
                max_active = max(max_active, active)
                await asyncio.sleep(0.05)
                active -= 1

        await asyncio.gather(*[task() for _ in range(6)])
        assert max_active == 2


class TestTokenBucket:
    @pytest.mark.asyncio
    async def test_unlimited_rpm_does_not_throttle(self) -> None:
        limiter = LLMRateLimiter(max_rpm=0, max_concurrent=100)
        start = time.monotonic()

        for _ in range(10):
            async with limiter:
                pass

        elapsed = time.monotonic() - start
        assert elapsed < 0.5  # should be near-instant

    @pytest.mark.asyncio
    async def test_rpm_limit_throttles(self) -> None:
        # 60 RPM = 1 per second. Start with full bucket of 60 tokens.
        limiter = LLMRateLimiter(max_rpm=60, max_concurrent=100)

        # Drain all 60 tokens fast
        for _ in range(60):
            async with limiter:
                pass

        # Next request should be throttled (~1 second wait)
        start = time.monotonic()
        async with limiter:
            pass
        elapsed = time.monotonic() - start
        assert elapsed >= 0.5  # at least half a second of throttling


class TestContextManager:
    @pytest.mark.asyncio
    async def test_release_on_exception(self) -> None:
        limiter = LLMRateLimiter(max_rpm=0, max_concurrent=1)

        with pytest.raises(ValueError, match="boom"):
            async with limiter:
                raise ValueError("boom")

        # Should still be able to acquire after exception
        async with limiter:
            pass  # no deadlock
