# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Shield graph matching logic."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock

import pytest

from shield_worker.models import IncomingAlert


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


def _make_record(**kwargs):
    """Create a dict that behaves like an asyncpg Record."""
    return kwargs


# ── score_update matching ────────────────────────────────────────────────────


async def test_match_score_update_finds_users(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author_abc",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91, "coordination": 0.45},
    )

    # Simulate: two users have this entity in their graph
    conn.fetch.return_value = [
        _make_record(user_id="user-1", relationship="follows"),
        _make_record(user_id="user-2", relationship="followed_by"),
    ]

    matches = await matcher.match(alert)

    assert len(matches) == 2
    assert matches[0].user_id == "user-1"
    assert matches[0].relationship == "follows"
    assert matches[1].user_id == "user-2"
    assert matches[1].relationship == "followed_by"


async def test_match_score_update_no_users(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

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
    matches = await matcher.match(alert)
    assert matches == []


# ── campaign_detected matching ───────────────────────────────────────────────


async def test_match_campaign_finds_exposed_users(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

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

    # First call: fetch campaign member IDs from cd_campaigns
    # Second call: cross-reference members against user_graph
    conn.fetchval.return_value = ["member_a", "member_b", "member_c"]
    conn.fetch.return_value = [
        _make_record(user_id="user-1", target_author_id="member_a", relationship="follows"),
        _make_record(user_id="user-1", target_author_id="member_c", relationship="follows"),
        _make_record(user_id="user-3", target_author_id="member_b", relationship="interaction"),
    ]

    matches = await matcher.match(alert)

    # user-1 has 2 members in graph — should be aggregated into 1 match with count
    # user-3 has 1 member in graph
    assert len(matches) == 2

    user1_match = next(m for m in matches if m.user_id == "user-1")
    assert user1_match.campaign_member_count == 2

    user3_match = next(m for m in matches if m.user_id == "user-3")
    assert user3_match.campaign_member_count == 1


async def test_match_campaign_no_members_found(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="campaign_detected",
        entity_type="campaign",
        entity_id="campaign-uuid-2",
        severity="high",
        title="Campaign detected",
        body="3 accounts",
        scores={"confidence": 0.7},
        campaign={
            "campaign_id": "campaign-uuid-2",
            "member_count": 3,
            "signal_count": 8,
        },
    )

    conn.fetchval.return_value = None  # No members found
    matches = await matcher.match(alert)
    assert matches == []


# ── Alert type classification ────────────────────────────────────────────────


async def test_classify_score_update_follows_as_bot_follower(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Automation score 0.91",
        scores={"automation": 0.91},
    )

    conn.fetch.return_value = [
        _make_record(user_id="user-1", relationship="follows"),
    ]

    matches = await matcher.match(alert)
    assert matches[0].shield_alert_type == "shield_bot_follower"


async def test_classify_score_update_followed_by_as_new_threat(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="high",
        title="Account flagged",
        body="Coordination score 0.85",
        scores={"coordination": 0.85},
    )

    conn.fetch.return_value = [
        _make_record(user_id="user-1", relationship="followed_by"),
    ]

    matches = await matcher.match(alert)
    assert matches[0].shield_alert_type == "shield_new_threat_follower"


async def test_classify_score_update_interaction_as_suspicious(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="score_update",
        entity_type="account",
        entity_id="hashed_author",
        severity="medium",
        title="Account flagged",
        body="Some flag",
        scores={"automation": 0.6},
    )

    conn.fetch.return_value = [
        _make_record(user_id="user-1", relationship="interaction"),
    ]

    matches = await matcher.match(alert)
    assert matches[0].shield_alert_type == "shield_suspicious_interaction"


async def test_classify_campaign_as_campaign_exposure(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="campaign_detected",
        entity_type="campaign",
        entity_id="campaign-uuid-1",
        severity="high",
        title="Campaign detected",
        body="Coordinated accounts",
        scores={"confidence": 0.8},
        campaign={
            "campaign_id": "campaign-uuid-1",
            "member_count": 5,
            "signal_count": 10,
        },
    )

    conn.fetchval.return_value = ["member_a"]
    conn.fetch.return_value = [
        _make_record(user_id="user-1", target_author_id="member_a", relationship="follows"),
    ]

    matches = await matcher.match(alert)
    assert matches[0].shield_alert_type == "shield_campaign_exposure"


# ── Unknown alert type handling ──────────────────────────────────────────────


async def test_unknown_alert_type_returns_empty(mock_pool):
    from shield_worker.matcher import ShieldMatcher

    pool, conn = mock_pool
    matcher = ShieldMatcher(pool)

    alert = IncomingAlert(
        alert_type="some_future_alert_type",
        entity_type="unknown",
        entity_id="some-id",
        severity="low",
        title="Unknown",
        body="Unknown alert type",
        scores={},
    )

    matches = await matcher.match(alert)
    assert matches == []
