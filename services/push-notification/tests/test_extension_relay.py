"""Tests for the ExtensionRelay module."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, call

import pytest

from push_worker.extension_relay import ExtensionRelay
from push_worker.models import PushMessage


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture()
def message() -> PushMessage:
    return PushMessage(
        user_id="usr_42",
        alert_type="campaign_detected",
        severity="high",
        title="Campaign Alert",
        body="A coordinated campaign was detected.",
        action_url="/dashboard/campaigns/c1",
        entity_id="camp_001",
        metadata={"confidence": 0.92},
        created_at="2026-05-19T12:00:00Z",
    )


@pytest.fixture()
def mock_exchange() -> AsyncMock:
    exchange = AsyncMock()
    exchange.publish = AsyncMock()
    return exchange


@pytest.fixture()
def mock_channel(mock_exchange: AsyncMock) -> AsyncMock:
    channel = AsyncMock()
    channel.get_exchange = AsyncMock(return_value=mock_exchange)
    return channel


@pytest.fixture()
def relay(mock_channel: AsyncMock) -> ExtensionRelay:
    return ExtensionRelay(mock_channel)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


class TestRelayPublish:
    @pytest.mark.asyncio
    async def test_publishes_correct_payload(
        self,
        relay: ExtensionRelay,
        mock_exchange: AsyncMock,
        message: PushMessage,
    ) -> None:
        await relay.relay(message)

        mock_exchange.publish.assert_called_once()
        published_msg = mock_exchange.publish.call_args[0][0]
        payload = json.loads(published_msg.body.decode())

        assert payload["alert_type"] == "campaign_detected"
        assert payload["severity"] == "high"
        assert payload["title"] == "Campaign Alert"
        assert payload["body"] == "A coordinated campaign was detected."
        assert payload["action_url"] == "/dashboard/campaigns/c1"
        assert payload["entity_id"] == "camp_001"
        assert payload["user_id"] == "usr_42"
        assert payload["metadata"] == {"confidence": 0.92}

    @pytest.mark.asyncio
    async def test_routing_key_is_push_extension(
        self,
        relay: ExtensionRelay,
        mock_exchange: AsyncMock,
        message: PushMessage,
    ) -> None:
        await relay.relay(message)

        call_kwargs = mock_exchange.publish.call_args
        assert call_kwargs.kwargs["routing_key"] == "push.extension"

    @pytest.mark.asyncio
    async def test_message_content_type(
        self,
        relay: ExtensionRelay,
        mock_exchange: AsyncMock,
        message: PushMessage,
    ) -> None:
        await relay.relay(message)

        published_msg = mock_exchange.publish.call_args[0][0]
        assert published_msg.content_type == "application/json"


class TestExchangeCaching:
    @pytest.mark.asyncio
    async def test_exchange_fetched_lazily(
        self,
        relay: ExtensionRelay,
        mock_channel: AsyncMock,
    ) -> None:
        # Before any relay call, exchange should not have been fetched.
        mock_channel.get_exchange.assert_not_called()

    @pytest.mark.asyncio
    async def test_exchange_cached_after_first_relay(
        self,
        relay: ExtensionRelay,
        mock_channel: AsyncMock,
        message: PushMessage,
    ) -> None:
        await relay.relay(message)
        await relay.relay(message)

        # get_exchange should only be called once despite two relay calls.
        mock_channel.get_exchange.assert_called_once_with("alerts.trigger")
