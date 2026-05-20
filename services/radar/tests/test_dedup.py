# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Radar deduplication logic."""
from __future__ import annotations

from unittest.mock import AsyncMock

import pytest


@pytest.fixture
def redis_client():
    """Mock Redis client."""
    r = AsyncMock()
    r.set = AsyncMock(return_value=True)  # NX succeeds (key was set)
    return r


async def test_is_duplicate_returns_false_for_new_alert(redis_client):
    from radar_worker.dedup import RadarDedup

    dedup = RadarDedup(redis_client, window_seconds=1800)
    result = await dedup.is_duplicate(
        user_id="user-1",
        alert_type="radar_volume_spike",
        item_id="watchlist-1",
    )
    assert result is False


async def test_is_duplicate_sets_redis_key_atomically(redis_client):
    from radar_worker.dedup import RadarDedup

    dedup = RadarDedup(redis_client, window_seconds=1800)
    await dedup.is_duplicate(
        user_id="user-1",
        alert_type="radar_volume_spike",
        item_id="watchlist-1",
    )
    redis_client.set.assert_called_once()
    call_kwargs = redis_client.set.call_args
    key = call_kwargs[0][0]
    assert key == "radar:dedup:user-1:radar_volume_spike:watchlist-1"
    assert call_kwargs[1]["ex"] == 1800
    assert call_kwargs[1]["nx"] is True


async def test_is_duplicate_returns_true_when_key_exists(redis_client):
    from radar_worker.dedup import RadarDedup

    # SET NX returns None when key already exists
    redis_client.set.return_value = None
    dedup = RadarDedup(redis_client, window_seconds=1800)
    result = await dedup.is_duplicate(
        user_id="user-1",
        alert_type="radar_volume_spike",
        item_id="watchlist-1",
    )
    assert result is True


async def test_dedup_key_format_is_deterministic(redis_client):
    from radar_worker.dedup import RadarDedup

    dedup = RadarDedup(redis_client, window_seconds=1800)
    key = dedup._build_key("user-abc", "radar_sentiment_shift", "item-xyz")
    assert key == "radar:dedup:user-abc:radar_sentiment_shift:item-xyz"


async def test_custom_window_is_used(redis_client):
    from radar_worker.dedup import RadarDedup

    dedup = RadarDedup(redis_client, window_seconds=120)
    await dedup.is_duplicate("u", "t", "e")
    call_kwargs = redis_client.set.call_args
    assert call_kwargs[1]["ex"] == 120
