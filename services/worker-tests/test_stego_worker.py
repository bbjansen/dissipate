# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for SteganalysisWorker — stub model, flag updates, skip logic."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from PIL import Image

from shared.events import AnalysisReadyMessage


# ── Helpers ───────────────────────────────────────────────────────────────

def _make_msg(
    observation_id: str | None = None,
    stages: list[str] | None = None,
) -> AnalysisReadyMessage:
    return AnalysisReadyMessage(
        observation_id=observation_id or str(uuid.uuid4()),
        platform="x_twitter",
        analysis_stages=stages or ["stego"],
        priority=5,
    )


def _obs_row(
    stego_flag: str = "suspicious",
    has_media: bool = True,
    platform_data: str | None = None,
) -> dict:
    if platform_data is None:
        platform_data = json.dumps({"media_url": "https://cdn.example.com/img.jpg"})
    return {
        "stego_flag": stego_flag,
        "has_media": has_media,
        "platform_data": platform_data,
        "platform": "x_twitter",
    }


# ── Tests ─────────────────────────────────────────────────────────────────

class TestSteganalysisWorkerProcess:
    """Unit tests for SteganalysisWorker.process()."""

    @pytest.fixture(autouse=True)
    def _import_worker(self):
        from stego_worker.worker import SteganalysisWorker
        self.worker = SteganalysisWorker()

    async def test_skip_already_clean(
        self, mock_pool: AsyncMock, mock_conn: AsyncMock, observation_id: str,
    ):
        """Observations already flagged 'clean' should be skipped."""
        mock_conn.fetchrow.return_value = _obs_row(stego_flag="clean")
        msg = _make_msg(observation_id=observation_id)

        result = await self.worker.process(msg, mock_pool)

        assert result is True
        # No updates should be performed
        mock_conn.execute.assert_not_called()

    async def test_skip_already_confirmed(
        self, mock_pool: AsyncMock, mock_conn: AsyncMock, observation_id: str,
    ):
        """Observations already flagged 'confirmed_payload' should be skipped."""
        mock_conn.fetchrow.return_value = _obs_row(stego_flag="confirmed_payload")
        msg = _make_msg(observation_id=observation_id)

        result = await self.worker.process(msg, mock_pool)

        assert result is True

    async def test_skip_no_media(
        self, mock_pool: AsyncMock, mock_conn: AsyncMock, observation_id: str,
    ):
        """Observations without media should be skipped."""
        mock_conn.fetchrow.return_value = _obs_row(has_media=False)
        msg = _make_msg(observation_id=observation_id)

        result = await self.worker.process(msg, mock_pool)

        assert result is True

    async def test_observation_not_found(
        self, mock_pool: AsyncMock, mock_conn: AsyncMock, observation_id: str,
    ):
        """Missing observation should return False."""
        mock_conn.fetchrow.return_value = None
        msg = _make_msg(observation_id=observation_id)

        result = await self.worker.process(msg, mock_pool)

        assert result is False

    @patch("stego_worker.worker.download_image")
    async def test_download_failure(
        self,
        mock_download: AsyncMock,
        mock_pool: AsyncMock,
        mock_conn: AsyncMock,
        observation_id: str,
    ):
        """Failed media download should return False."""
        mock_conn.fetchrow.return_value = _obs_row()
        mock_download.return_value = None
        msg = _make_msg(observation_id=observation_id)

        result = await self.worker.process(msg, mock_pool)

        assert result is False

    @patch("stego_worker.worker.predict")
    @patch("stego_worker.worker.download_image")
    async def test_stub_model_returns_clean(
        self,
        mock_download: AsyncMock,
        mock_predict: MagicMock,
        mock_pool: AsyncMock,
        mock_conn: AsyncMock,
        observation_id: str,
    ):
        """Stub model returns 0.0 — observation should be flagged 'clean'."""
        mock_conn.fetchrow.return_value = _obs_row(stego_flag="suspicious")
        mock_download.return_value = Image.new("RGB", (224, 224))
        mock_predict.return_value = 0.0

        # Mock _ensure_stego_columns to avoid schema checks
        mock_conn.fetchval.return_value = True

        msg = _make_msg(observation_id=observation_id)
        result = await self.worker.process(msg, mock_pool)

        assert result is True
        # Should have called execute twice: UPDATE observations, UPDATE media_fingerprints
        assert mock_conn.execute.call_count == 2

        # Verify the observations UPDATE sets flag to 'clean'
        obs_update_call = mock_conn.execute.call_args_list[0]
        assert "UPDATE observations" in obs_update_call[0][0]
        assert obs_update_call[0][1] == "clean"  # $1 = new_flag

    @patch("stego_worker.worker.predict")
    @patch("stego_worker.worker.download_image")
    async def test_high_score_flags_confirmed(
        self,
        mock_download: AsyncMock,
        mock_predict: MagicMock,
        mock_pool: AsyncMock,
        mock_conn: AsyncMock,
        observation_id: str,
    ):
        """Score above threshold should flag 'confirmed_payload'."""
        mock_conn.fetchrow.return_value = _obs_row(stego_flag="suspicious")
        mock_download.return_value = Image.new("RGB", (224, 224))
        mock_predict.return_value = 0.85

        mock_conn.fetchval.return_value = True

        msg = _make_msg(observation_id=observation_id)
        result = await self.worker.process(msg, mock_pool)

        assert result is True
        obs_update_call = mock_conn.execute.call_args_list[0]
        assert obs_update_call[0][1] == "confirmed_payload"

    @patch("stego_worker.worker.predict")
    @patch("stego_worker.worker.download_image")
    async def test_not_checked_flag_is_processed(
        self,
        mock_download: AsyncMock,
        mock_predict: MagicMock,
        mock_pool: AsyncMock,
        mock_conn: AsyncMock,
        observation_id: str,
    ):
        """Observations with stego_flag='not_checked' should be processed."""
        mock_conn.fetchrow.return_value = _obs_row(stego_flag="not_checked")
        mock_download.return_value = Image.new("RGB", (224, 224))
        mock_predict.return_value = 0.1

        mock_conn.fetchval.return_value = True

        msg = _make_msg(observation_id=observation_id)
        result = await self.worker.process(msg, mock_pool)

        assert result is True


class TestSteganalysisWorkerProperties:
    """Verify worker metadata matches spec."""

    def test_worker_name(self):
        from stego_worker.worker import SteganalysisWorker
        assert SteganalysisWorker().worker_name == "stego"

    def test_queue_name(self):
        from stego_worker.worker import SteganalysisWorker
        assert SteganalysisWorker().queue_name == "q.feature.stego"

    def test_prefetch_count(self):
        from stego_worker.worker import SteganalysisWorker
        assert SteganalysisWorker().prefetch_count == 2

    def test_stage_name(self):
        from stego_worker.worker import SteganalysisWorker
        assert SteganalysisWorker().stage_name == "stego"


class TestStubModel:
    """Test that the stub model works correctly when no weights file exists."""

    @patch("stego_worker.model.os.path.isfile", return_value=False)
    def test_stub_returns_zero(self, _mock_isfile):
        """With no model file, predict() should return 0.0."""
        # Reset module-level state
        import stego_worker.model as mod
        mod._model = None
        mod._stub_mode = False

        image = Image.new("RGB", (224, 224))
        score = mod.predict(image)
        assert score == 0.0
        assert mod._stub_mode is True


class TestMediaURLExtraction:
    """Test _extract_media_url with various platform_data formats."""

    def _extract(self, data):
        from stego_worker.worker import SteganalysisWorker
        return SteganalysisWorker._extract_media_url(json.dumps(data) if data else None)

    def test_direct_media_url(self):
        assert self._extract({"media_url": "https://x.com/img.jpg"}) == "https://x.com/img.jpg"

    def test_twitter_media_array(self):
        data = {"media": [{"url": "https://pbs.twimg.com/media/abc.jpg"}]}
        assert self._extract(data) == "https://pbs.twimg.com/media/abc.jpg"

    def test_none_returns_none(self):
        assert self._extract(None) is None

    def test_empty_dict(self):
        assert self._extract({}) is None

    def test_dict_input_bypasses_json_parse(self):
        """When platform_data is already a dict (e.g. JSONB column), extraction still works."""
        from stego_worker.worker import SteganalysisWorker
        data = {"media": [{"url": "https://pbs.twimg.com/media/xyz.jpg"}]}
        assert SteganalysisWorker._extract_media_url(data) == "https://pbs.twimg.com/media/xyz.jpg"
