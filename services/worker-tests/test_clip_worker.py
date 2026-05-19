# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for CLIPWorker — embedding generation, skip logic, failure paths."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import numpy as np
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
        analysis_stages=stages or ["clip"],
        priority=5,
    )


def _obs_row(
    has_media: bool = True,
    platform_data: str | None = None,
) -> dict:
    if platform_data is None:
        platform_data = json.dumps({"media_url": "https://cdn.example.com/img.jpg"})
    return {
        "has_media": has_media,
        "platform_data": platform_data,
        "platform": "x_twitter",
    }


# ── Tests ─────────────────────────────────────────────────────────────────

class TestCLIPWorkerProcess:
    """Unit tests for CLIPWorker.process()."""

    @pytest.fixture(autouse=True)
    def _import_worker(self):
        # Import inside fixture to avoid heavy torch import at module level
        from clip_worker.worker import CLIPWorker
        self.worker = CLIPWorker()

    async def test_skip_when_no_media(
        self, mock_pool: AsyncMock, mock_conn: AsyncMock, observation_id: str,
    ):
        """Observations without media should be acked with success=True."""
        mock_conn.fetchrow.return_value = _obs_row(has_media=False)
        msg = _make_msg(observation_id=observation_id)

        result = await self.worker.process(msg, mock_pool)

        assert result is True
        mock_conn.execute.assert_not_called()

    async def test_observation_not_found(
        self, mock_pool: AsyncMock, mock_conn: AsyncMock, observation_id: str,
    ):
        """Missing observation should return False."""
        mock_conn.fetchrow.return_value = None
        msg = _make_msg(observation_id=observation_id)

        result = await self.worker.process(msg, mock_pool)

        assert result is False

    async def test_no_media_url_in_platform_data(
        self, mock_pool: AsyncMock, mock_conn: AsyncMock, observation_id: str,
    ):
        """platform_data without a recognizable media URL should return False."""
        mock_conn.fetchrow.return_value = _obs_row(
            has_media=True,
            platform_data=json.dumps({"text": "hello"}),
        )
        msg = _make_msg(observation_id=observation_id)

        result = await self.worker.process(msg, mock_pool)

        assert result is False

    @patch("clip_worker.worker.download_image")
    async def test_media_download_failure(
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

    @patch("clip_worker.worker.generate_embedding")
    @patch("clip_worker.worker.download_image")
    async def test_successful_embedding(
        self,
        mock_download: AsyncMock,
        mock_embed: MagicMock,
        mock_pool: AsyncMock,
        mock_conn: AsyncMock,
        observation_id: str,
    ):
        """Successful pipeline: download -> embed -> store."""
        mock_conn.fetchrow.return_value = _obs_row()
        mock_download.return_value = Image.new("RGB", (224, 224))

        # Produce a valid 512-dim embedding
        embedding = np.random.randn(512).astype(np.float32)
        mock_embed.return_value = embedding
        msg = _make_msg(observation_id=observation_id)

        result = await self.worker.process(msg, mock_pool)

        assert result is True
        # Verify INSERT was called
        mock_conn.execute.assert_called_once()
        call_args = mock_conn.execute.call_args
        assert "INSERT INTO media_fingerprints" in call_args[0][0]

    @patch("clip_worker.worker.generate_embedding")
    @patch("clip_worker.worker.download_image")
    async def test_embedding_shape_is_512(
        self,
        mock_download: AsyncMock,
        mock_embed: MagicMock,
        mock_pool: AsyncMock,
        mock_conn: AsyncMock,
        observation_id: str,
    ):
        """Embedding passed to DB must be 512-dimensional."""
        mock_conn.fetchrow.return_value = _obs_row()
        mock_download.return_value = Image.new("RGB", (224, 224))

        embedding = np.random.randn(512).astype(np.float32)
        mock_embed.return_value = embedding
        msg = _make_msg(observation_id=observation_id)

        await self.worker.process(msg, mock_pool)

        call_args = mock_conn.execute.call_args
        stored_embedding = call_args[0][3]  # $3 = clip_embedding
        assert stored_embedding.shape == (512,)


class TestCLIPWorkerProperties:
    """Verify worker metadata matches spec."""

    def test_worker_name(self):
        from clip_worker.worker import CLIPWorker
        assert CLIPWorker().worker_name == "clip"

    def test_queue_name(self):
        from clip_worker.worker import CLIPWorker
        assert CLIPWorker().queue_name == "q.feature.clip"

    def test_prefetch_count(self):
        from clip_worker.worker import CLIPWorker
        assert CLIPWorker().prefetch_count == 4

    def test_stage_name(self):
        from clip_worker.worker import CLIPWorker
        assert CLIPWorker().stage_name == "clip"


class TestMediaURLExtraction:
    """Test _extract_media_url with various platform_data formats."""

    def _extract(self, data):
        from clip_worker.worker import CLIPWorker
        return CLIPWorker._extract_media_url(json.dumps(data) if data else None)

    def test_direct_media_url(self):
        assert self._extract({"media_url": "https://x.com/img.jpg"}) == "https://x.com/img.jpg"

    def test_twitter_media_array(self):
        data = {"media": [{"url": "https://pbs.twimg.com/media/abc.jpg"}]}
        assert self._extract(data) == "https://pbs.twimg.com/media/abc.jpg"

    def test_attachments_array(self):
        data = {"attachments": [{"url": "https://cdn.bsky.app/img.png"}]}
        assert self._extract(data) == "https://cdn.bsky.app/img.png"

    def test_none_platform_data(self):
        assert self._extract(None) is None

    def test_empty_dict(self):
        assert self._extract({}) is None

    def test_string_media_list(self):
        data = {"media": ["https://example.com/image.jpg"]}
        assert self._extract(data) == "https://example.com/image.jpg"

    def test_dict_input_bypasses_json_parse(self):
        """When platform_data is already a dict (e.g. JSONB column), extraction still works."""
        from clip_worker.worker import CLIPWorker
        data = {"media": [{"url": "https://pbs.twimg.com/media/xyz.jpg"}]}
        assert CLIPWorker._extract_media_url(data) == "https://pbs.twimg.com/media/xyz.jpg"
