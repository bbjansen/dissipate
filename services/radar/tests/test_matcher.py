# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Radar watchlist matching logic."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest

from radar_worker.models import IncomingAlert, WatchlistItem


# ── Fixtures ─────────────────────────────────────────────────────────────────


@pytest.fixture
def mock_pool():
    """Create a mock asyncpg pool with context-managed connection."""
    pool = MagicMock()
    conn = AsyncMock()
    ctx = AsyncMock()
    ctx.__aenter__ = AsyncMock(return_value=conn)
    ctx.__aexit__ = AsyncMock(return_value=False)
    pool.acquire.return_value = ctx
    return pool, conn


def _make_watchlist_row(**overrides):
    """Create a dict simulating a radar_watchlists row."""
    defaults = {
        "id": "wl-1",
        "user_id": "user-1",
        "item_type": "account",
        "item_value": "hashed_author_abc",
        "label": None,
        "enabled": True,
        "min_severity": "medium",
        "track_sentiment": False,
        "volume_threshold": 3.0,
    }
    defaults.update(overrides)
    return defaults


# ── score_update matching ────────────────────────────────────────────────────


async def test_match_score_update_finds_account_watchlist(mock_pool):
    from radar_worker.matcher import RadarMatcher

    pool, conn = mock_pool
    matcher = RadarMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author_abc",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91},
    )

    conn.fetch.return_value = [
        _make_watchlist_row(id="wl-1", user_id="user-1", item_value="hashed_author_abc"),
        _make_watchlist_row(id="wl-2", user_id="user-2", item_value="hashed_author_abc"),
    ]

    matches = await matcher.match_alert(alert)
    assert len(matches) == 2
    assert matches[0]["watchlist_item"].id == "wl-1"
    assert matches[0]["radar_alert_type"] == "radar_account_flagged"
    assert matches[1]["watchlist_item"].user_id == "user-2"


async def test_match_score_update_no_watchers(mock_pool):
    from radar_worker.matcher import RadarMatcher

    pool, conn = mock_pool
    matcher = RadarMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="unknown_entity",
        severity="medium",
        title="Account flagged",
        body="Some description",
        scores={"automation": 0.6},
    )

    conn.fetch.return_value = []
    matches = await matcher.match_alert(alert)
    assert matches == []


# ── campaign_detected matching ───────────────────────────────────────────────


async def test_match_campaign_finds_account_watchers(mock_pool):
    from radar_worker.matcher import RadarMatcher

    pool, conn = mock_pool
    matcher = RadarMatcher(pool)

    alert = IncomingAlert(
        alert_type="campaign_detected",
        entity_type="campaign",
        entity_id="campaign-uuid-1",
        severity="high",
        title="Campaign detected",
        body="5 coordinated accounts",
        scores={"confidence": 0.82},
        campaign={
            "campaign_id": "campaign-uuid-1",
            "member_count": 5,
            "signal_count": 12,
        },
    )

    # First call: fetch campaign member IDs
    conn.fetchval.return_value = ["member_a", "member_b"]
    # Second call: match members against account watchlists
    conn.fetch.return_value = [
        _make_watchlist_row(id="wl-3", user_id="user-1", item_value="member_a"),
    ]

    matches = await matcher.match_alert(alert)
    assert len(matches) == 1
    assert matches[0]["radar_alert_type"] == "radar_coordination_spike"


async def test_match_campaign_no_members(mock_pool):
    from radar_worker.matcher import RadarMatcher

    pool, conn = mock_pool
    matcher = RadarMatcher(pool)

    alert = IncomingAlert(
        alert_type="campaign_detected",
        entity_type="campaign",
        entity_id="campaign-uuid-2",
        severity="high",
        title="Campaign detected",
        body="3 accounts",
        scores={"confidence": 0.7},
        campaign={"campaign_id": "campaign-uuid-2", "member_count": 3, "signal_count": 8},
    )

    conn.fetchval.return_value = None
    matches = await matcher.match_alert(alert)
    assert matches == []


# ── disabled items are skipped ───────────────────────────────────────────────


async def test_disabled_watchlist_items_are_excluded(mock_pool):
    from radar_worker.matcher import RadarMatcher

    pool, conn = mock_pool
    matcher = RadarMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author_abc",
        severity="high",
        title="Account flagged",
        body="Score update",
        scores={"automation": 0.9},
    )

    conn.fetch.return_value = [
        _make_watchlist_row(id="wl-1", user_id="user-1", enabled=False),
    ]

    matches = await matcher.match_alert(alert)
    assert matches == []


# ── severity filtering ───────────────────────────────────────────────────────


async def test_severity_below_watchlist_minimum_is_filtered(mock_pool):
    from radar_worker.matcher import RadarMatcher

    pool, conn = mock_pool
    matcher = RadarMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author_abc",
        severity="low",
        title="Account flagged",
        body="Low severity",
        scores={"automation": 0.3},
    )

    conn.fetch.return_value = [
        _make_watchlist_row(id="wl-1", user_id="user-1", min_severity="high"),
    ]

    matches = await matcher.match_alert(alert)
    assert matches == []


# ── unknown alert type ───────────────────────────────────────────────────────


async def test_unknown_alert_type_returns_empty(mock_pool):
    from radar_worker.matcher import RadarMatcher

    pool, conn = mock_pool
    matcher = RadarMatcher(pool)

    alert = IncomingAlert(
        alert_type="some_future_type",
        entity_type="unknown",
        entity_id="some-id",
        severity="low",
        title="Unknown",
        body="Unknown",
        scores={},
    )

    matches = await matcher.match_alert(alert)
    assert matches == []
