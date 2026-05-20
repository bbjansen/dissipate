# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for the Radar worker — event-driven and periodic detection flows."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from radar_worker.models import IncomingAlert, RadarPushMessage, WatchlistItem


# ── Fixtures ─────────────────────────────────────────────────────────────────


@pytest.fixture
def mock_deps():
    """Create all mocked dependencies for RadarWorker."""
    pool = MagicMock()
    conn = AsyncMock()
    ctx = AsyncMock()
    ctx.__aenter__ = AsyncMock(return_value=conn)
    ctx.__aexit__ = AsyncMock(return_value=False)
    pool.acquire.return_value = ctx

    redis_client = AsyncMock()
    redis_client.set = AsyncMock(return_value=True)

    exchange = AsyncMock()
    exchange.publish = AsyncMock()

    return pool, conn, redis_client, exchange


def _make_watchlist_item(**overrides) -> WatchlistItem:
    defaults = {
        "id": "wl-1",
        "user_id": "user-1",
        "item_type": "account",
        "item_value": "hashed_author",
        "enabled": True,
        "min_severity": "medium",
        "track_sentiment": False,
        "volume_threshold": 3.0,
    }
    defaults.update(overrides)
    return WatchlistItem(**defaults)


# ── Event-driven alert processing ────────────────────────────────────────────


async def test_process_score_update_publishes_radar_alert(mock_deps):
    from radar_worker.worker import RadarWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = RadarWorker.__new__(RadarWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    # Mock matcher to return one match
    worker._matcher.match_alert = AsyncMock(return_value=[
        {
            "watchlist_item": _make_watchlist_item(),
            "radar_alert_type": "radar_account_flagged",
        },
    ])

    # Mock subscription fetch
    conn.fetch.return_value = [
        {
            "user_id": "user-1",
            "categories": {},
            "severity_floor": "medium",
            "channel": "web_push",
        },
    ]

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91},
    )

    await worker._process_alert(alert)

    exchange.publish.assert_called_once()
    published_body = json.loads(exchange.publish.call_args[0][0].body.decode())
    assert published_body["user_id"] == "user-1"
    assert published_body["alert_type"] == "radar_account_flagged"


async def test_duplicate_alert_is_suppressed(mock_deps):
    from radar_worker.worker import RadarWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = RadarWorker.__new__(RadarWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match_alert = AsyncMock(return_value=[
        {
            "watchlist_item": _make_watchlist_item(),
            "radar_alert_type": "radar_account_flagged",
        },
    ])

    # Dedup returns None (key already exists = duplicate)
    redis_client.set.return_value = None

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91},
    )

    await worker._process_alert(alert)
    exchange.publish.assert_not_called()


async def test_no_matches_means_no_publish(mock_deps):
    from radar_worker.worker import RadarWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = RadarWorker.__new__(RadarWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match_alert = AsyncMock(return_value=[])

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="unknown_entity",
        severity="high",
        title="Account flagged",
        body="Score update",
        scores={"automation": 0.9},
    )

    await worker._process_alert(alert)
    exchange.publish.assert_not_called()


# ── Volume spike polling ─────────────────────────────────────────────────────


async def test_poll_volume_spikes_publishes_on_spike(mock_deps):
    from radar_worker.worker import RadarWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = RadarWorker.__new__(RadarWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    # Mock matcher to return active hashtag watchlist items
    worker._matcher.get_active_items = AsyncMock(return_value=[
        _make_watchlist_item(
            id="wl-ht-1", user_id="user-1",
            item_type="hashtag", item_value="#climatescam",
            volume_threshold=3.0,
        ),
    ])

    # Mock volume query: current=200, baseline=[50]*20
    conn.fetchval.return_value = 200  # current count
    conn.fetch.side_effect = [
        # baseline buckets
        [{"cnt": 50}] * 20,
        # subscription fetch for publish
        [{"user_id": "user-1", "categories": {}, "severity_floor": "low", "channel": "web_push"}],
    ]

    await worker._poll_volume_spikes()

    exchange.publish.assert_called_once()
    published_body = json.loads(exchange.publish.call_args[0][0].body.decode())
    assert published_body["alert_type"] == "radar_volume_spike"
    assert "#climatescam" in published_body["title"]


async def test_poll_volume_spikes_no_spike_no_publish(mock_deps):
    from radar_worker.worker import RadarWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = RadarWorker.__new__(RadarWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.get_active_items = AsyncMock(return_value=[
        _make_watchlist_item(
            id="wl-ht-1", user_id="user-1",
            item_type="hashtag", item_value="#normaltopic",
            volume_threshold=3.0,
        ),
    ])

    # Current count is within baseline range — no spike
    # Baseline has variance (mean=50, std~10), so 55 is well within 3-sigma (threshold ~80)
    conn.fetchval.return_value = 55
    conn.fetch.return_value = [
        {"cnt": 40}, {"cnt": 60}, {"cnt": 45}, {"cnt": 55}, {"cnt": 50},
        {"cnt": 40}, {"cnt": 60}, {"cnt": 45}, {"cnt": 55}, {"cnt": 50},
        {"cnt": 40}, {"cnt": 60}, {"cnt": 45}, {"cnt": 55}, {"cnt": 50},
        {"cnt": 40}, {"cnt": 60}, {"cnt": 45}, {"cnt": 55}, {"cnt": 50},
    ]

    await worker._poll_volume_spikes()

    exchange.publish.assert_not_called()


# ── Audit logging ────────────────────────────────────────────────────────────


async def test_radar_event_is_logged(mock_deps):
    from radar_worker.worker import RadarWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = RadarWorker.__new__(RadarWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match_alert = AsyncMock(return_value=[
        {
            "watchlist_item": _make_watchlist_item(),
            "radar_alert_type": "radar_account_flagged",
        },
    ])

    conn.fetch.return_value = [
        {"user_id": "user-1", "categories": {}, "severity_floor": "medium", "channel": "web_push"},
    ]

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91},
    )

    await worker._process_alert(alert)

    # Verify that _log_radar_event was called (conn.execute for INSERT)
    insert_calls = [c for c in conn.execute.call_args_list if "radar_events" in str(c)]
    assert len(insert_calls) >= 1
