# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for Shield worker Pydantic models."""
from __future__ import annotations

import json
from datetime import datetime, timezone

import pytest
from pydantic import ValidationError


def test_incoming_score_update_parses():
    from shield_worker.models import IncomingAlert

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
    assert alert.entity_id == "abc123_hashed"
    assert alert.severity == "high"
    assert alert.scores["automation"] == 0.91


def test_incoming_campaign_alert_parses():
    from shield_worker.models import IncomingAlert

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


def test_incoming_alert_rejects_missing_fields():
    from shield_worker.models import IncomingAlert

    with pytest.raises(ValidationError):
        IncomingAlert.model_validate({"alert_type": "score_update"})


def test_shield_push_message_serializes():
    from shield_worker.models import ShieldPushMessage

    msg = ShieldPushMessage(
        user_id="550e8400-e29b-41d4-a716-446655440000",
        alert_type="shield_bot_follower",
        severity="high",
        title="Suspicious account in your network",
        body="An account you follow was flagged as coordinated (score: 0.82)",
        entity_id="abc123_hashed",
        entity_type="account",
        action_url="/accounts?id=abc123",
        channels=["web_push", "extension"],
        metadata={
            "scores": {"automation": 0.45, "coordination": 0.82},
            "relationship": "follows",
            "campaign_id": None,
        },
    )
    data = json.loads(msg.model_dump_json())
    assert data["user_id"] == "550e8400-e29b-41d4-a716-446655440000"
    assert data["alert_type"] == "shield_bot_follower"
    assert data["channels"] == ["web_push", "extension"]
    assert "created_at" in data


def test_shield_push_message_default_channels():
    from shield_worker.models import ShieldPushMessage

    msg = ShieldPushMessage(
        user_id="550e8400-e29b-41d4-a716-446655440000",
        alert_type="shield_suspicious_interaction",
        severity="medium",
        title="Flagged interaction",
        body="An account you interacted with was flagged",
        entity_id="xyz789",
        entity_type="account",
        action_url="/accounts?id=xyz789",
    )
    assert msg.channels == ["web_push", "extension"]
    assert msg.metadata == {}


def test_shield_alert_type_enum_values():
    from shield_worker.models import ShieldAlertType

    assert ShieldAlertType.BOT_FOLLOWER == "shield_bot_follower"
    assert ShieldAlertType.CAMPAIGN_EXPOSURE == "shield_campaign_exposure"
    assert ShieldAlertType.SUSPICIOUS_INTERACTION == "shield_suspicious_interaction"
    assert ShieldAlertType.NEW_THREAT_FOLLOWER == "shield_new_threat_follower"
    assert ShieldAlertType.GRAPH_SCAN_COMPLETE == "shield_graph_scan_complete"


def test_severity_enum_ordering():
    from shield_worker.models import Severity

    assert Severity.CRITICAL.rank > Severity.HIGH.rank
    assert Severity.HIGH.rank > Severity.MEDIUM.rank
    assert Severity.MEDIUM.rank > Severity.LOW.rank


def test_severity_meets_threshold():
    from shield_worker.models import Severity

    assert Severity.HIGH.meets_threshold(Severity.MEDIUM)
    assert Severity.HIGH.meets_threshold(Severity.HIGH)
    assert not Severity.LOW.meets_threshold(Severity.MEDIUM)
