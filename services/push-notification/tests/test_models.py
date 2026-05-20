"""Tests for push notification Pydantic models."""
from __future__ import annotations

import pytest
from push_worker.models import PushMessage, Severity, WebPushSubscription


class TestSeverityEnum:
    def test_all_values(self) -> None:
        assert Severity.low.value == "low"
        assert Severity.medium.value == "medium"
        assert Severity.high.value == "high"
        assert Severity.critical.value == "critical"

    def test_membership(self) -> None:
        assert len(Severity) == 4


class TestPushMessage:
    @pytest.fixture()
    def full_payload(self) -> dict:
        return {
            "user_id": "usr_abc123",
            "alert_type": "campaign_detected",
            "severity": "high",
            "title": "New campaign detected",
            "body": "A coordinated campaign targeting topic X was identified.",
            "entity_id": "camp_001",
            "entity_type": "campaign",
            "action_url": "/dashboard/campaigns/camp_001",
            "channels": ["web_push", "email"],
            "metadata": {"confidence": 0.92},
            "created_at": "2026-05-19T12:00:00Z",
        }

    def test_parses_all_fields(self, full_payload: dict) -> None:
        msg = PushMessage(**full_payload)
        assert msg.user_id == "usr_abc123"
        assert msg.alert_type == "campaign_detected"
        assert msg.severity == Severity.high
        assert msg.title == "New campaign detected"
        assert msg.entity_id == "camp_001"
        assert msg.entity_type == "campaign"
        assert msg.action_url == "/dashboard/campaigns/camp_001"
        assert msg.channels == ["web_push", "email"]
        assert msg.metadata == {"confidence": 0.92}
        assert msg.created_at == "2026-05-19T12:00:00Z"

    def test_minimal_fields(self) -> None:
        msg = PushMessage(
            user_id="usr_1",
            alert_type="anomaly",
            severity="low",
            title="Test",
            body="Something happened",
            created_at="2026-05-19T00:00:00Z",
        )
        assert msg.entity_id is None
        assert msg.entity_type is None
        assert msg.action_url is None
        assert msg.channels == ["web_push"]
        assert msg.metadata == {}

    def test_severity_from_string(self) -> None:
        msg = PushMessage(
            user_id="u",
            alert_type="a",
            severity="critical",
            title="t",
            body="b",
            created_at="2026-01-01T00:00:00Z",
        )
        assert msg.severity == Severity.critical

    def test_invalid_severity_rejected(self) -> None:
        with pytest.raises(Exception):
            PushMessage(
                user_id="u",
                alert_type="a",
                severity="unknown",
                title="t",
                body="b",
                created_at="2026-01-01T00:00:00Z",
            )


class TestWebPushSubscription:
    def test_defaults(self) -> None:
        sub = WebPushSubscription(
            endpoint="https://push.example.com/send/abc",
            p256dh="BNcRdreALRFXTkOOUH...",
            auth="tBHItJI5svbpC7...",
            user_id="usr_42",
        )
        assert sub.severity_floor == Severity.medium
        assert sub.categories == {}

    def test_custom_severity_floor(self) -> None:
        sub = WebPushSubscription(
            endpoint="https://push.example.com/send/abc",
            p256dh="key",
            auth="auth",
            user_id="usr_1",
            severity_floor="critical",
        )
        assert sub.severity_floor == Severity.critical

    def test_with_categories(self) -> None:
        sub = WebPushSubscription(
            endpoint="https://push.example.com/send/abc",
            p256dh="key",
            auth="auth",
            user_id="usr_1",
            categories={"campaigns": True, "anomalies": False},
        )
        assert sub.categories["campaigns"] is True
