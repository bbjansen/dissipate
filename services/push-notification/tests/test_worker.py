"""Tests for the PushWorker consumer orchestration."""
from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from push_worker.models import PushMessage, Severity
from push_worker.worker import PushWorker


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_config() -> SimpleNamespace:
    return SimpleNamespace(
        VAPID_PRIVATE_KEY="fake-private-key",
        VAPID_CLAIMS_EMAIL="mailto:test@dissipate.io",
        AMQP_URL="amqp://localhost",
        DATABASE_URL="postgresql://localhost/test",
        PREFETCH_COUNT=10,
        QUEUE_NAME="q.push.deliver",
    )


def _make_pool() -> MagicMock:
    pool = MagicMock()
    conn = AsyncMock()
    ctx = AsyncMock()
    ctx.__aenter__.return_value = conn
    ctx.__aexit__.return_value = False
    pool.acquire.return_value = ctx
    pool._conn = conn  # stash for assertions
    return pool


def _make_channel() -> AsyncMock:
    channel = AsyncMock()
    exchange = AsyncMock()
    channel.get_exchange = AsyncMock(return_value=exchange)
    return channel


def _make_raw_message(payload: dict) -> MagicMock:
    """Create a mock aio_pika incoming message."""
    raw = MagicMock()
    raw.body = json.dumps(payload).encode()
    ctx = AsyncMock()
    ctx.__aenter__.return_value = None
    ctx.__aexit__.return_value = False
    raw.process.return_value = ctx
    return raw


def _valid_payload(**overrides: object) -> dict:
    base = {
        "user_id": "usr_42",
        "alert_type": "campaign_detected",
        "severity": "high",
        "title": "Campaign Alert",
        "body": "A coordinated campaign was detected.",
        "action_url": "/dashboard/campaigns/c1",
        "entity_id": "camp_001",
        "channels": ["web_push", "extension"],
        "metadata": {},
        "created_at": "2026-05-19T12:00:00Z",
    }
    base.update(overrides)
    return base


def _web_push_sub(**overrides: object) -> dict:
    base = {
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
    base.update(overrides)
    return base


def _extension_sub(**overrides: object) -> dict:
    base = {
        "id": "sub_2",
        "user_id": "usr_42",
        "endpoint": "",
        "p256dh": "",
        "auth": "",
        "channel": "extension",
        "categories": None,
        "severity_floor": "medium",
        "digest_enabled": False,
        "digest_interval": None,
    }
    base.update(overrides)
    return base


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture()
def config() -> SimpleNamespace:
    return _make_config()


@pytest.fixture()
def pool() -> MagicMock:
    return _make_pool()


@pytest.fixture()
def channel() -> AsyncMock:
    return _make_channel()


@pytest.fixture()
def worker(config: SimpleNamespace, pool: MagicMock, channel: AsyncMock) -> PushWorker:
    return PushWorker(config, pool, channel)  # type: ignore[arg-type]


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


class TestValidMessageWebPush:
    @pytest.mark.asyncio
    async def test_delivers_via_web_push(
        self, worker: PushWorker, pool: MagicMock
    ) -> None:
        pool._conn.fetch.return_value = [_web_push_sub()]
        raw = _make_raw_message(_valid_payload())

        with patch.object(worker._web_push, "deliver", new_callable=AsyncMock, return_value=True) as mock_deliver:
            await worker.handle_message(raw)

        mock_deliver.assert_called_once()
        # Verify log_delivery was called with "delivered"
        insert_call = pool._conn.execute.call_args
        assert "INSERT" in insert_call[0][0]
        assert insert_call[0][6] == "delivered"

    @pytest.mark.asyncio
    async def test_410_removes_subscription(
        self, worker: PushWorker, pool: MagicMock
    ) -> None:
        pool._conn.fetch.return_value = [_web_push_sub()]
        raw = _make_raw_message(_valid_payload())

        with patch.object(worker._web_push, "deliver", new_callable=AsyncMock, return_value=False):
            await worker.handle_message(raw)

        # Should have called execute twice: DELETE + INSERT (log)
        assert pool._conn.execute.call_count == 2
        delete_call = pool._conn.execute.call_args_list[0]
        assert "DELETE" in delete_call[0][0]
        log_call = pool._conn.execute.call_args_list[1]
        assert log_call[0][6] == "failed"


class TestValidMessageExtension:
    @pytest.mark.asyncio
    async def test_delivers_via_extension_relay(
        self, worker: PushWorker, pool: MagicMock, channel: AsyncMock
    ) -> None:
        pool._conn.fetch.return_value = [_extension_sub()]
        raw = _make_raw_message(_valid_payload())

        with patch.object(worker._extension_relay, "relay", new_callable=AsyncMock) as mock_relay:
            await worker.handle_message(raw)

        mock_relay.assert_called_once()
        # Verify log_delivery was called with "delivered"
        insert_call = pool._conn.execute.call_args
        assert insert_call[0][5] == "extension"
        assert insert_call[0][6] == "delivered"


class TestSeverityGating:
    @pytest.mark.asyncio
    async def test_low_message_skipped_when_floor_is_high(
        self, worker: PushWorker, pool: MagicMock
    ) -> None:
        pool._conn.fetch.return_value = [_web_push_sub(severity_floor="high")]
        raw = _make_raw_message(_valid_payload(severity="low"))

        with patch.object(worker._web_push, "deliver", new_callable=AsyncMock) as mock_deliver:
            await worker.handle_message(raw)

        mock_deliver.assert_not_called()
        pool._conn.execute.assert_not_called()

    @pytest.mark.asyncio
    async def test_critical_message_passes_high_floor(
        self, worker: PushWorker, pool: MagicMock
    ) -> None:
        pool._conn.fetch.return_value = [_web_push_sub(severity_floor="high")]
        raw = _make_raw_message(_valid_payload(severity="critical"))

        with patch.object(worker._web_push, "deliver", new_callable=AsyncMock, return_value=True):
            await worker.handle_message(raw)

        # log_delivery should have been called
        assert pool._conn.execute.call_count == 1


class TestCategoryGating:
    @pytest.mark.asyncio
    async def test_disabled_category_skipped(
        self, worker: PushWorker, pool: MagicMock
    ) -> None:
        sub = _web_push_sub(categories={"campaign_detected": {"enabled": False}})
        pool._conn.fetch.return_value = [sub]
        raw = _make_raw_message(_valid_payload())

        with patch.object(worker._web_push, "deliver", new_callable=AsyncMock) as mock_deliver:
            await worker.handle_message(raw)

        mock_deliver.assert_not_called()

    @pytest.mark.asyncio
    async def test_enabled_category_passes(
        self, worker: PushWorker, pool: MagicMock
    ) -> None:
        sub = _web_push_sub(categories={"campaign_detected": {"enabled": True}})
        pool._conn.fetch.return_value = [sub]
        raw = _make_raw_message(_valid_payload())

        with patch.object(worker._web_push, "deliver", new_callable=AsyncMock, return_value=True):
            await worker.handle_message(raw)

        assert pool._conn.execute.call_count == 1


class TestInvalidMessage:
    @pytest.mark.asyncio
    async def test_invalid_json_logged_and_skipped(
        self, worker: PushWorker, pool: MagicMock
    ) -> None:
        raw = MagicMock()
        raw.body = b"not valid json"
        ctx = AsyncMock()
        ctx.__aenter__.return_value = None
        ctx.__aexit__.return_value = False
        raw.process.return_value = ctx

        # Should not raise
        await worker.handle_message(raw)

        # No DB calls should have happened
        pool._conn.fetch.assert_not_called()
        pool._conn.execute.assert_not_called()


class TestNoSubscriptions:
    @pytest.mark.asyncio
    async def test_no_subs_returns_early(
        self, worker: PushWorker, pool: MagicMock
    ) -> None:
        pool._conn.fetch.return_value = []
        raw = _make_raw_message(_valid_payload())

        with patch.object(worker._web_push, "deliver", new_callable=AsyncMock) as mock_deliver:
            await worker.handle_message(raw)

        mock_deliver.assert_not_called()
        pool._conn.execute.assert_not_called()


class TestDeliveryError:
    @pytest.mark.asyncio
    async def test_exception_logs_failed_delivery(
        self, worker: PushWorker, pool: MagicMock
    ) -> None:
        pool._conn.fetch.return_value = [_web_push_sub()]
        raw = _make_raw_message(_valid_payload())

        with patch.object(
            worker._web_push, "deliver", new_callable=AsyncMock, side_effect=RuntimeError("boom")
        ):
            await worker.handle_message(raw)

        # Should have logged delivery as "failed"
        insert_call = pool._conn.execute.call_args
        assert insert_call[0][6] == "failed"
