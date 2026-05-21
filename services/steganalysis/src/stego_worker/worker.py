# SPDX-License-Identifier: AGPL-3.0-only
"""SteganalysisWorker — detects steganographic payloads in media.

Queue: q.feature.stego  |  Exchange: analysis.ready  |  Prefetch: 2

Combines neural-network (EfficientNet) inference with classical
statistical methods (chi-squared, DCT coefficient analysis, SPA).
The final score is the maximum across all methods; metadata records
which method(s) triggered the detection threshold.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Optional

import asyncpg
import structlog

from shared.base_worker import BaseWorker
from shared.events import AnalysisReadyMessage
from stego_worker.classical import run_classical_analysis
from stego_worker.media import download_image
from stego_worker.model import predict

logger = structlog.get_logger()

# Score threshold — above this we flag as confirmed_payload
_CONFIRMATION_THRESHOLD = 0.5


class SteganalysisWorker(BaseWorker):
    def __init__(self) -> None:
        super().__init__()
        self._schema_checked = False

    @property
    def worker_name(self) -> str:
        return "stego"

    @property
    def queue_name(self) -> str:
        return "q.feature.stego"

    @property
    def prefetch_count(self) -> int:
        return 2

    @property
    def stage_name(self) -> str:
        return "stego"

    async def process(
        self,
        msg: AnalysisReadyMessage,
        pool: asyncpg.Pool,
    ) -> bool:
        log = logger.bind(
            worker=self.worker_name,
            observation_id=msg.observation_id,
        )

        async with pool.acquire() as conn:
            # Fetch observation
            row = await conn.fetchrow(
                "SELECT stego_flag, has_media, platform_data, platform "
                "FROM observations WHERE observation_id = $1",
                msg.observation_id,
            )
            if row is None:
                log.warning("observation.not_found")
                return False

            # Only process if stego_flag indicates triage interest
            stego_flag = row["stego_flag"]
            if stego_flag not in ("suspicious", "not_checked"):
                log.debug("stego.skip_flag", stego_flag=stego_flag)
                return True

            if not row["has_media"]:
                log.debug("stego.no_media")
                return True

            # Extract media URL
            media_url = self._extract_media_url(row["platform_data"])
            if media_url is None:
                log.warning("media_url.not_found")
                return False

            # Download media
            downloaded = await download_image(media_url)
            if downloaded is None:
                log.warning("media.download_failed", url=media_url)
                return False

            # --- Neural network inference ---
            nn_score = predict(downloaded.image)

            # --- Classical steganalysis methods ---
            classical = run_classical_analysis(
                downloaded.image,
                jpeg_bytes=downloaded.raw_bytes if downloaded.is_jpeg else None,
            )

            # --- Combine scores: final = max across all methods ---
            method_scores = {
                "efficientnet": nn_score,
                "chi_squared": classical.chi_squared.score,
                "dct_coefficient": classical.dct.anomaly_score,
                "sample_pair_analysis": classical.spa.score,
            }
            final_score = max(method_scores.values())
            triggered_methods = [
                name for name, s in method_scores.items()
                if s >= _CONFIRMATION_THRESHOLD
            ]

            is_confirmed = final_score >= _CONFIRMATION_THRESHOLD
            new_flag = "confirmed_payload" if is_confirmed else "clean"

            log.info(
                "stego.result",
                nn_score=nn_score,
                chi_squared_score=classical.chi_squared.score,
                chi_squared_p_value=classical.chi_squared.p_value,
                dct_score=classical.dct.anomaly_score,
                spa_score=classical.spa.score,
                spa_embedding_rate=classical.spa.embedding_rate,
                final_score=final_score,
                triggered_methods=triggered_methods,
                flag=new_flag,
            )

            # Build detection metadata
            detection_metadata = {
                "methods": {
                    "efficientnet": {"score": nn_score},
                    "chi_squared": {
                        "score": classical.chi_squared.score,
                        "p_value": classical.chi_squared.p_value,
                    },
                    "dct_coefficient": {
                        "score": classical.dct.anomaly_score,
                        "benford_divergence": classical.dct.benford_divergence,
                        "histogram_symmetry": classical.dct.histogram_symmetry,
                    },
                    "sample_pair_analysis": {
                        "score": classical.spa.score,
                        "embedding_rate": classical.spa.embedding_rate,
                    },
                },
                "triggered_methods": triggered_methods,
                "final_score": final_score,
            }

            # Update observations table
            await conn.execute(
                """
                UPDATE observations
                SET stego_flag = $1::stego_triage,
                    stego_score = $2,
                    stego_checked_at = $3,
                    updated_at = $4
                WHERE observation_id = $5
                """,
                new_flag,
                final_score,
                datetime.now(timezone.utc),
                datetime.now(timezone.utc),
                msg.observation_id,
            )

            # Ensure stego columns exist on media_fingerprints (once per lifetime)
            if not self._schema_checked:
                await self._ensure_stego_columns(conn)
                self._schema_checked = True

            # Determine which model to credit
            if triggered_methods:
                model_name = "+".join(sorted(triggered_methods))
            else:
                model_name = "ensemble"

            await conn.execute(
                """
                UPDATE media_fingerprints
                SET stego_model = $1,
                    stego_confidence = $2,
                    stego_detected_at = $3,
                    stego_metadata = $4
                WHERE observation_id = $5
                """,
                model_name,
                final_score,
                datetime.now(timezone.utc) if is_confirmed else None,
                json.dumps(detection_metadata),
                msg.observation_id,
            )

            return True

    _VALID_COL_TYPES = frozenset({"text", "real", "timestamptz", "jsonb"})

    @staticmethod
    async def _ensure_stego_columns(conn: asyncpg.Connection) -> None:
        """Add stego columns to media_fingerprints if they do not exist."""
        for col, col_type in (
            ("stego_model", "text"),
            ("stego_confidence", "real"),
            ("stego_detected_at", "timestamptz"),
            ("stego_metadata", "jsonb"),
        ):
            if col_type not in SteganalysisWorker._VALID_COL_TYPES:
                raise ValueError(f"Invalid column type: {col_type}")
            exists = await conn.fetchval(
                """
                SELECT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'media_fingerprints' AND column_name = $1
                )
                """,
                col,
            )
            if not exists:
                logger.info("stego.alter_table", column=col, type=col_type)
                await conn.execute(
                    f'ALTER TABLE media_fingerprints ADD COLUMN IF NOT EXISTS "{col}" {col_type}'
                )

    @staticmethod
    def _extract_media_url(platform_data: Any) -> Optional[str]:
        """Extract the first media URL from platform_data.

        Handles both a JSON string (text column) and a dict (JSONB column).
        """
        if not platform_data:
            return None

        # Parse JSON string into dict; if already a dict (JSONB), use as-is
        if isinstance(platform_data, str):
            try:
                data: Any = json.loads(platform_data)
            except (json.JSONDecodeError, TypeError):
                return None
        elif isinstance(platform_data, dict):
            data = platform_data
        else:
            return None

        if isinstance(data, dict):
            if "media_url" in data:
                return str(data["media_url"])
            media_list = data.get("media", [])
            if isinstance(media_list, list) and media_list:
                first = media_list[0]
                if isinstance(first, dict):
                    return first.get("url") or first.get("media_url")
                if isinstance(first, str):
                    return first
            attachments = data.get("attachments", [])
            if isinstance(attachments, list) and attachments:
                first = attachments[0]
                if isinstance(first, dict):
                    return first.get("url")
                if isinstance(first, str):
                    return first
        return None
