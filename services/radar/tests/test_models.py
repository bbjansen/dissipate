# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Radar worker Pydantic models."""
from __future__ import annotations

import json
from datetime import datetime, timezone

import pytest
from pydantic import ValidationError


def test_incoming_alert_parses_campaign_detected():
    from radar_worker.models import IncomingAlert

    raw = {
        "alert_type": "campaign_detected",
        "entity_type": "campaign",
        "entity_id": "550e8400-e29b-41d4-a716-446655440000",
        "severity": "high",
        "title": "Campaign detected",
        "body": "5 coordinated accounts",
        "scores": {"confidence": 0.82},
        "campaign": {
            "campaign_id": "550e8400-e29b-41d4-a716-446655440000",
            "member_count": 5,
            "signal_count": 12,
        },
    }
    alert = IncomingAlert.model_validate(raw)
    assert alert.alert_type == "campaign_detected"
    assert alert.campaign is not None
    assert alert.campaign["member_count"] == 5


def test_incoming_alert_parses_score_update():
    from radar_worker.models import IncomingAlert

    raw = {
        "alert_type": "score_update",
        "entity_type": "account",
        "entity_id": "abc123_hashed",
        "severity": "high",
        "title": "Account flagged",
        "body": "Automation score 0.91",
        "scores": {"automation": 0.91, "coordination": 0.45},
    }
    alert = IncomingAlert.model_validate(raw)
    assert alert.alert_type == "score_update"
    assert alert.scores["automation"] == 0.91


def test_incoming_alert_rejects_missing_fields():
    from radar_worker.models import IncomingAlert

    with pytest.raises(ValidationError):
        IncomingAlert.model_validate({"alert_type": "score_update"})


def test_watchlist_item_model():
    from radar_worker.models import WatchlistItem

    item = WatchlistItem(
        id="550e8400-e29b-41d4-a716-446655440000",
        user_id="660e8400-e29b-41d4-a716-446655440001",
        item_type="hashtag",
        item_value="#climatescam",
        label="Climate Scam",
        enabled=True,
        min_severity="medium",
        track_sentiment=True,
        volume_threshold=3.0,
    )
    assert item.item_type == "hashtag"
    assert item.volume_threshold == 3.0
    assert item.track_sentiment is True


def test_watchlist_item_defaults():
    from radar_worker.models import WatchlistItem

    item = WatchlistItem(
        id="550e8400-e29b-41d4-a716-446655440000",
        user_id="660e8400-e29b-41d4-a716-446655440001",
        item_type="keyword",
        item_value="vaccine mandate",
    )
    assert item.enabled is True
    assert item.min_severity == "medium"
    assert item.track_sentiment is False
    assert item.volume_threshold == 3.0
    assert item.label is None


def test_radar_push_message_serializes():
    from radar_worker.models import RadarPushMessage

    msg = RadarPushMessage(
        user_id="550e8400-e29b-41d4-a716-446655440000",
        alert_type="radar_volume_spike",
        severity="high",
        title="Volume spike — #climatescam",
        body="Hashtag surged to 847 posts/15min (baseline: 120)",
        entity_id="watchlist-item-id",
        entity_type="watchlist_item",
        action_url="/radar?item=abc123",
        channels=["web_push", "extension"],
        metadata={
            "watchlist_id": "uuid",
            "item_value": "#climatescam",
            "item_type": "hashtag",
            "current_count": 847,
            "baseline_mean": 120,
            "z_score": 4.2,
        },
    )
    data = json.loads(msg.model_dump_json())
    assert data["alert_type"] == "radar_volume_spike"
    assert data["channels"] == ["web_push", "extension"]
    assert "created_at" in data


def test_radar_push_message_default_channels():
    from radar_worker.models import RadarPushMessage

    msg = RadarPushMessage(
        user_id="550e8400-e29b-41d4-a716-446655440000",
        alert_type="radar_sentiment_shift",
        severity="medium",
        title="Sentiment shift",
        body="Sentiment changed",
        entity_id="watchlist-item-id",
        entity_type="watchlist_item",
        action_url="/radar?item=abc123",
    )
    assert msg.channels == ["web_push", "extension"]
    assert msg.metadata == {}


def test_radar_alert_type_enum_values():
    from radar_worker.models import RadarAlertType

    assert RadarAlertType.VOLUME_SPIKE == "radar_volume_spike"
    assert RadarAlertType.SENTIMENT_SHIFT == "radar_sentiment_shift"
    assert RadarAlertType.COORDINATION_SPIKE == "radar_coordination_spike"
    assert RadarAlertType.ACCOUNT_FLAGGED == "radar_account_flagged"


def test_severity_enum_ordering():
    from radar_worker.models import Severity

    assert Severity.CRITICAL.rank > Severity.HIGH.rank
    assert Severity.HIGH.rank > Severity.MEDIUM.rank
    assert Severity.MEDIUM.rank > Severity.LOW.rank


def test_severity_meets_threshold():
    from radar_worker.models import Severity

    assert Severity.HIGH.meets_threshold(Severity.MEDIUM)
    assert Severity.HIGH.meets_threshold(Severity.HIGH)
    assert not Severity.LOW.meets_threshold(Severity.MEDIUM)
