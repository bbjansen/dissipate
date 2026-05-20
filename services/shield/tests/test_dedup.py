# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Shield deduplication logic."""
from __future__ import annotations

from unittest.mock import AsyncMock

import pytest


@pytest.fixture
def redis_client():
    """Mock Redis client."""
    r = AsyncMock()
    r.get = AsyncMock(return_value=None)
    r.setex = AsyncMock()
    return r


async def test_is_duplicate_returns_false_for_new_alert(redis_client):
    from shield_worker.dedup import ShieldDedup

    dedup = ShieldDedup(redis_client, window_seconds=900)
    result = await dedup.is_duplicate(
        user_id="user-1",
        alert_type="shield_bot_follower",
        entity_id="entity-1",
    )
    assert result is False


async def test_is_duplicate_sets_redis_key_on_new_alert(redis_client):
    from shield_worker.dedup import ShieldDedup

    dedup = ShieldDedup(redis_client, window_seconds=900)
    await dedup.is_duplicate(
        user_id="user-1",
        alert_type="shield_bot_follower",
        entity_id="entity-1",
    )
    redis_client.setex.assert_called_once()
    call_args = redis_client.setex.call_args
    key = call_args[0][0]
    ttl = call_args[0][1]
    assert key == "shield:dedup:user-1:shield_bot_follower:entity-1"
    assert ttl == 900


async def test_is_duplicate_returns_true_for_existing_key(redis_client):
    from shield_worker.dedup import ShieldDedup

    redis_client.get.return_value = "1"
    dedup = ShieldDedup(redis_client, window_seconds=900)
    result = await dedup.is_duplicate(
        user_id="user-1",
        alert_type="shield_bot_follower",
        entity_id="entity-1",
    )
    assert result is True


async def test_is_duplicate_does_not_set_key_when_already_exists(redis_client):
    from shield_worker.dedup import ShieldDedup

    redis_client.get.return_value = "1"
    dedup = ShieldDedup(redis_client, window_seconds=900)
    await dedup.is_duplicate(
        user_id="user-1",
        alert_type="shield_bot_follower",
        entity_id="entity-1",
    )
    redis_client.setex.assert_not_called()


async def test_dedup_key_format_is_deterministic(redis_client):
    from shield_worker.dedup import ShieldDedup

    dedup = ShieldDedup(redis_client, window_seconds=900)
    key = dedup._build_key("user-abc", "shield_campaign_exposure", "entity-xyz")
    assert key == "shield:dedup:user-abc:shield_campaign_exposure:entity-xyz"


async def test_custom_window_is_used(redis_client):
    from shield_worker.dedup import ShieldDedup

    dedup = ShieldDedup(redis_client, window_seconds=60)
    await dedup.is_duplicate("u", "t", "e")
    call_args = redis_client.setex.call_args
    assert call_args[0][1] == 60
