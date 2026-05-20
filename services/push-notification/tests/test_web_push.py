"""Tests for the WebPushDelivery module."""
from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from push_worker.models import PushMessage, Severity, WebPushSubscription
from push_worker.web_push import WebPushDelivery


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture()
def config() -> SimpleNamespace:
    """Minimal Config-like object with VAPID fields."""
    return SimpleNamespace(
        VAPID_PRIVATE_KEY="fake-private-key",
        VAPID_CLAIMS_EMAIL="mailto:test@dissipate.io",
    )


@pytest.fixture()
def delivery(config: SimpleNamespace) -> WebPushDelivery:
    return WebPushDelivery(config)  # type: ignore[arg-type]


@pytest.fixture()
def subscription() -> WebPushSubscription:
    return WebPushSubscription(
        endpoint="https://push.example.com/send/abc123",
        p256dh="BNcRdreALRFXTkOOUHd1234567890",
        auth="tBHItJI5svbpC7abcdef",
        user_id="usr_42",
    )


@pytest.fixture()
def message() -> PushMessage:
    return PushMessage(
        user_id="usr_42",
        alert_type="campaign_detected",
        severity="high",
        title="Campaign Alert",
        body="A coordinated campaign was detected.",
        action_url="/dashboard/campaigns/c1",
        created_at="2026-05-19T12:00:00Z",
    )


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


class TestSuccessfulDelivery:
    @pytest.mark.asyncio
    async def test_returns_true(
        self,
        delivery: WebPushDelivery,
        subscription: WebPushSubscription,
        message: PushMessage,
    ) -> None:
        with patch("push_worker.web_push.webpush") as mock_wp:
            result = await delivery.deliver(subscription, message)

        assert result is True
        mock_wp.assert_called_once()

    @pytest.mark.asyncio
    async def test_payload_structure(
        self,
        delivery: WebPushDelivery,
        subscription: WebPushSubscription,
        message: PushMessage,
    ) -> None:
        with patch("push_worker.web_push.webpush") as mock_wp:
            await delivery.deliver(subscription, message)

        call_kwargs = mock_wp.call_args
        payload = json.loads(call_kwargs.kwargs["data"])

        assert payload["title"] == "Campaign Alert"
        assert payload["body"] == "A coordinated campaign was detected."
        assert payload["action_url"] == "/dashboard/campaigns/c1"
        assert payload["alert_type"] == "campaign_detected"
        assert payload["severity"] == "high"

    @pytest.mark.asyncio
    async def test_subscription_info_passed(
        self,
        delivery: WebPushDelivery,
        subscription: WebPushSubscription,
        message: PushMessage,
    ) -> None:
        with patch("push_worker.web_push.webpush") as mock_wp:
            await delivery.deliver(subscription, message)

        call_kwargs = mock_wp.call_args
        sub_info = call_kwargs.kwargs["subscription_info"]

        assert sub_info["endpoint"] == subscription.endpoint
        assert sub_info["keys"]["p256dh"] == subscription.p256dh
        assert sub_info["keys"]["auth"] == subscription.auth


class TestGoneSubscription:
    @pytest.mark.asyncio
    async def test_410_returns_false(
        self,
        delivery: WebPushDelivery,
        subscription: WebPushSubscription,
        message: PushMessage,
    ) -> None:
        from pywebpush import WebPushException

        response_410 = MagicMock()
        response_410.status_code = 410

        exc = WebPushException("Gone")
        exc.response = response_410

        with patch("push_worker.web_push.webpush", side_effect=exc):
            result = await delivery.deliver(subscription, message)

        assert result is False


class TestOtherErrors:
    @pytest.mark.asyncio
    async def test_non_410_reraises(
        self,
        delivery: WebPushDelivery,
        subscription: WebPushSubscription,
        message: PushMessage,
    ) -> None:
        from pywebpush import WebPushException

        response_500 = MagicMock()
        response_500.status_code = 500

        exc = WebPushException("Server Error")
        exc.response = response_500

        with patch("push_worker.web_push.webpush", side_effect=exc):
            with pytest.raises(WebPushException):
                await delivery.deliver(subscription, message)

    @pytest.mark.asyncio
    async def test_no_response_reraises(
        self,
        delivery: WebPushDelivery,
        subscription: WebPushSubscription,
        message: PushMessage,
    ) -> None:
        from pywebpush import WebPushException

        exc = WebPushException("Connection refused")
        exc.response = None

        with patch("push_worker.web_push.webpush", side_effect=exc):
            with pytest.raises(WebPushException):
                await delivery.deliver(subscription, message)
