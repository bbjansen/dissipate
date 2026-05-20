"""Tests for the PushDB database layer."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, call

import pytest

from push_worker.db import PushDB


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture()
def mock_conn() -> AsyncMock:
    """A mock asyncpg connection with .fetch and .execute."""
    conn = AsyncMock()
    return conn


@pytest.fixture()
def mock_pool(mock_conn: AsyncMock) -> MagicMock:
    """A mock asyncpg pool whose acquire() context-manager yields *mock_conn*."""
    pool = MagicMock()
    ctx = AsyncMock()
    ctx.__aenter__.return_value = mock_conn
    ctx.__aexit__.return_value = False
    pool.acquire.return_value = ctx
    return pool


@pytest.fixture()
def db(mock_pool: AsyncMock) -> PushDB:
    return PushDB(mock_pool)


# ---------------------------------------------------------------------------
# Tests — get_subscriptions_for_user
# ---------------------------------------------------------------------------


class TestGetSubscriptions:
    @pytest.mark.asyncio
    async def test_returns_list_of_dicts(
        self, db: PushDB, mock_conn: AsyncMock
    ) -> None:
        row1 = {
            "id": "sub_1",
            "user_id": "usr_42",
            "endpoint": "https://push.example.com/abc",
            "p256dh": "key1",
            "auth": "auth1",
            "channel": "web_push",
            "categories": None,
            "severity_floor": "medium",
            "digest_enabled": False,
            "digest_interval": None,
        }
        # asyncpg.Record behaves like a dict — simulate with MagicMock
        record = MagicMock()
        record.keys.return_value = row1.keys()
        record.__iter__ = MagicMock(return_value=iter(row1.items()))
        # dict(record) uses __iter__ for Mapping, but simplest is to mock items()
        record.items.return_value = row1.items()

        # Provide a real dict-conversion path: asyncpg Records support dict().
        mock_conn.fetch.return_value = [row1]

        result = await db.get_subscriptions_for_user("usr_42")

        assert len(result) == 1
        assert result[0]["id"] == "sub_1"
        assert result[0]["user_id"] == "usr_42"
        assert result[0]["channel"] == "web_push"

    @pytest.mark.asyncio
    async def test_returns_empty_when_no_rows(
        self, db: PushDB, mock_conn: AsyncMock
    ) -> None:
        mock_conn.fetch.return_value = []

        result = await db.get_subscriptions_for_user("usr_missing")
        assert result == []

    @pytest.mark.asyncio
    async def test_query_uses_user_id_param(
        self, db: PushDB, mock_conn: AsyncMock
    ) -> None:
        mock_conn.fetch.return_value = []

        await db.get_subscriptions_for_user("usr_99")

        mock_conn.fetch.assert_called_once()
        args = mock_conn.fetch.call_args[0]
        assert args[1] == "usr_99"


# ---------------------------------------------------------------------------
# Tests — remove_subscription
# ---------------------------------------------------------------------------


class TestRemoveSubscription:
    @pytest.mark.asyncio
    async def test_calls_delete(self, db: PushDB, mock_conn: AsyncMock) -> None:
        await db.remove_subscription("https://push.example.com/send/abc123")

        mock_conn.execute.assert_called_once()
        args = mock_conn.execute.call_args[0]
        assert "DELETE" in args[0]
        assert args[1] == "https://push.example.com/send/abc123"


# ---------------------------------------------------------------------------
# Tests — log_delivery
# ---------------------------------------------------------------------------


class TestLogDelivery:
    @pytest.mark.asyncio
    async def test_calls_insert_with_correct_params(
        self, db: PushDB, mock_conn: AsyncMock
    ) -> None:
        await db.log_delivery(
            user_id="usr_42",
            alert_type="campaign_detected",
            entity_id="camp_001",
            severity="high",
            channel="web_push",
            status="delivered",
        )

        mock_conn.execute.assert_called_once()
        args = mock_conn.execute.call_args[0]
        assert "INSERT" in args[0]
        assert args[1] == "usr_42"
        assert args[2] == "campaign_detected"
        assert args[3] == "camp_001"
        assert args[4] == "high"
        assert args[5] == "web_push"
        assert args[6] == "delivered"

    @pytest.mark.asyncio
    async def test_entity_id_can_be_none(
        self, db: PushDB, mock_conn: AsyncMock
    ) -> None:
        await db.log_delivery(
            user_id="usr_42",
            alert_type="anomaly",
            entity_id=None,
            severity="low",
            channel="extension",
            status="delivered",
        )

        args = mock_conn.execute.call_args[0]
        assert args[3] is None


# ---------------------------------------------------------------------------
# Tests — update_delivery_status
# ---------------------------------------------------------------------------


class TestUpdateDeliveryStatus:
    @pytest.mark.asyncio
    async def test_delivered_sets_delivered_at(
        self, db: PushDB, mock_conn: AsyncMock
    ) -> None:
        await db.update_delivery_status("log_1", "delivered")

        args = mock_conn.execute.call_args[0]
        assert "delivered_at" in args[0]
        assert args[1] == "delivered"
        assert args[2] == "log_1"

    @pytest.mark.asyncio
    async def test_clicked_sets_clicked_at(
        self, db: PushDB, mock_conn: AsyncMock
    ) -> None:
        await db.update_delivery_status("log_2", "clicked")

        args = mock_conn.execute.call_args[0]
        assert "clicked_at" in args[0]
        assert args[1] == "clicked"
        assert args[2] == "log_2"

    @pytest.mark.asyncio
    async def test_other_status_updates_only_status(
        self, db: PushDB, mock_conn: AsyncMock
    ) -> None:
        await db.update_delivery_status("log_3", "failed")

        args = mock_conn.execute.call_args[0]
        assert "delivered_at" not in args[0]
        assert "clicked_at" not in args[0]
        assert args[1] == "failed"
        assert args[2] == "log_3"
