# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for the Shield worker — end-to-end message flow."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch, call
from datetime import datetime, timezone

import pytest

from shield_worker.models import IncomingAlert, ShieldPushMessage, Severity
from shield_worker.matcher import MatchResult


# ── Fixtures ─────────────────────────────────────────────────────────────────


@pytest.fixture
def mock_deps():
    """Create all mocked dependencies for ShieldWorker."""
    pool = MagicMock()
    conn = AsyncMock()
    ctx = AsyncMock()
    ctx.__aenter__ = AsyncMock(return_value=conn)
    ctx.__aexit__ = AsyncMock(return_value=False)
    pool.acquire.return_value = ctx

    redis_client = AsyncMock()
    redis_client.get = AsyncMock(return_value=None)
    redis_client.setex = AsyncMock()

    exchange = AsyncMock()
    exchange.publish = AsyncMock()

    return pool, conn, redis_client, exchange


# ── Message processing ───────────────────────────────────────────────────────


async def test_process_score_update_publishes_push_messages(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    # Mock matcher to return one match
    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_bot_follower",
        ),
    ])

    # Mock user preferences — user has web_push enabled, severity floor medium
    conn.fetch.return_value = [
        {
            "user_id": "user-1",
            "categories": {},
            "severity_floor": "medium",
            "channel": "web_push",
        }
    ]

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91, "coordination": 0.45},
    )

    await worker._process_alert(alert)

    # Verify publish was called
    exchange.publish.assert_called_once()
    published_body = json.loads(exchange.publish.call_args[0][0].body.decode())
    assert published_body["user_id"] == "user-1"
    assert published_body["alert_type"] == "shield_bot_follower"
    assert published_body["severity"] == "high"


async def test_duplicate_alert_is_suppressed(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_bot_follower",
        ),
    ])

    # Dedup returns True — this alert was already sent
    redis_client.get.return_value = "1"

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


async def test_severity_below_user_threshold_is_filtered(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="interaction",
            shield_alert_type="shield_suspicious_interaction",
        ),
    ])

    # User has severity floor set to "high" — medium alerts should be filtered
    conn.fetch.return_value = [
        {
            "user_id": "user-1",
            "categories": {},
            "severity_floor": "high",
            "channel": "web_push",
        }
    ]

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="medium",
        title="Account flagged",
        body="Low severity",
        scores={"automation": 0.5},
    )

    await worker._process_alert(alert)
    exchange.publish.assert_not_called()


async def test_user_disabled_category_is_filtered(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_bot_follower",
        ),
    ])

    # User has shield_bot_follower explicitly disabled
    conn.fetch.return_value = [
        {
            "user_id": "user-1",
            "categories": {"shield_bot_follower": {"enabled": False}},
            "severity_floor": "low",
            "channel": "web_push",
        }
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
    exchange.publish.assert_not_called()


async def test_campaign_exposure_aggregates_member_count_in_body(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_campaign_exposure",
            campaign_member_count=3,
            matched_entity_ids=["m1", "m2", "m3"],
        ),
    ])

    conn.fetch.return_value = [
        {
            "user_id": "user-1",
            "categories": {},
            "severity_floor": "low",
            "channel": "web_push",
        }
    ]

    alert = IncomingAlert(
        alert_type="campaign_detected",
        entity_type="campaign",
        entity_id="campaign-uuid",
        severity="high",
        title="Campaign detected",
        body="5 coordinated accounts",
        scores={"confidence": 0.82},
        campaign={
            "campaign_id": "campaign-uuid",
            "member_count": 5,
            "signal_count": 12,
        },
    )

    await worker._process_alert(alert)

    exchange.publish.assert_called_once()
    published_body = json.loads(exchange.publish.call_args[0][0].body.decode())
    assert "3" in published_body["body"]  # "3 accounts you follow are part of..."
    assert published_body["alert_type"] == "shield_campaign_exposure"
    assert published_body["metadata"]["campaign_id"] == "campaign-uuid"


async def test_no_subscriptions_means_no_publish(mock_deps):
    from shield_worker.worker import ShieldWorker

    pool, conn, redis_client, exchange = mock_deps

    worker = ShieldWorker.__new__(ShieldWorker)
    worker._pool = pool
    worker._redis = redis_client
    worker._publish_exchange = exchange
    worker._init_components()

    worker._matcher.match = AsyncMock(return_value=[
        MatchResult(
            user_id="user-1",
            relationship="follows",
            shield_alert_type="shield_bot_follower",
        ),
    ])

    # No subscriptions found for this user
    conn.fetch.return_value = []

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
