# SPDX-License-Identifier: AGPL-3.0-only
"""CLIPWorker — generates ViT-B/32 embeddings for media observations.

Queue: q.feature.clip  |  Exchange: analysis.ready  |  Prefetch: 4
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Optional

import asyncpg
import structlog
from pgvector.asyncpg import register_vector

from clip_worker.audio import is_audio_content, compute_audio_fingerprint
from clip_worker.embedder import generate_embedding
from clip_worker.media import download_image
from shared.base_worker import BaseWorker
from shared.events import AnalysisReadyMessage

logger = structlog.get_logger()

# Perceptual hash columns to ensure exist on media_fingerprints
_PHASH_COLUMNS = [
    ("phash", "text"),
    ("dhash", "text"),
    ("ahash", "text"),
    ("whash", "text"),
]


def _compute_perceptual_hashes(image) -> dict:
    """Compute 4 perceptual hash algorithms for near-duplicate detection.

    Uses imagehash library for pHash, dHash, aHash, and wHash.
    Returns empty dict if imagehash is not available.
    """
    try:
        import imagehash
    except ImportError:
        logger.warning("imagehash_not_installed", hint="pip install imagehash")
        return {}

    return {
        "phash": str(imagehash.phash(image)),
        "dhash": str(imagehash.dhash(image)),
        "ahash": str(imagehash.average_hash(image)),
        "whash": str(imagehash.whash(image)),
    }


async def _ensure_phash_columns(conn: asyncpg.Connection) -> None:
    """Add perceptual hash columns to media_fingerprints if they don't exist."""
    for col_name, col_type in _PHASH_COLUMNS:
        try:
            await conn.execute(f"""
                DO $$ BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_name = 'media_fingerprints'
                          AND column_name = '{col_name}'
                    ) THEN
                        ALTER TABLE media_fingerprints ADD COLUMN {col_name} {col_type};
                    END IF;
                END $$
            """)
        except Exception as exc:
            logger.debug("phash_column_ensure_failed", column=col_name, error=str(exc))


class CLIPWorker(BaseWorker):
    @property
    def worker_name(self) -> str:
        return "clip"

    @property
    def queue_name(self) -> str:
        return "q.feature.clip"

    @property
    def prefetch_count(self) -> int:
        return 4

    @property
    def stage_name(self) -> str:
        return "clip"

    async def start(self) -> None:
        """Override to register pgvector codec after pool creation."""
        await super().start()

    async def _register_pgvector(self, conn: asyncpg.Connection) -> None:
        await register_vector(conn)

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
            await self._register_pgvector(conn)

            # Fetch observation
            row = await conn.fetchrow(
                "SELECT has_media, platform_data, platform "
                "FROM observations WHERE observation_id = $1",
                msg.observation_id,
            )
            if row is None:
                log.warning("observation.not_found")
                return False

            # Skip non-media observations
            if not row["has_media"]:
                log.debug("observation.no_media")
                return True

            # Extract media URL from platform_data JSON
            media_url = self._extract_media_url(row["platform_data"])
            if media_url is None:
                log.warning("media_url.not_found")
                return False

            # Download media
            image = await download_image(media_url)
            if image is None:
                log.warning("media.download_failed", url=media_url)
                return False

            # Generate CLIP embedding
            embedding = generate_embedding(image)
            log.info("clip.embedding_generated", shape=embedding.shape)

            # Determine media type from URL or default
            media_type = self._guess_media_type(media_url)

            # Insert into media_fingerprints
            await conn.execute(
                """
                INSERT INTO media_fingerprints
                    (observation_id, media_url, clip_embedding, media_type, fingerprinted_at)
                VALUES ($1, $2, $3, $4, $5)
                ON CONFLICT DO NOTHING
                """,
                msg.observation_id,
                media_url,
                embedding,
                media_type,
                datetime.now(timezone.utc),
            )

            # Perceptual hashing for near-duplicate image detection
            phashes = _compute_perceptual_hashes(image)
            if phashes:
                await _ensure_phash_columns(conn)
                try:
                    await conn.execute(
                        """
                        UPDATE media_fingerprints
                        SET phash = $2, dhash = $3, ahash = $4, whash = $5
                        WHERE observation_id = $1
                        """,
                        msg.observation_id,
                        phashes.get("phash"),
                        phashes.get("dhash"),
                        phashes.get("ahash"),
                        phashes.get("whash"),
                    )
                    log.info("clip.perceptual_hashes_stored",
                             phash=phashes.get("phash"),
                             dhash=phashes.get("dhash"))
                except Exception as exc:
                    log.debug("perceptual_hash_store_failed", error=str(exc))

            # Audio fingerprinting for video/audio content
            if is_audio_content(media_url, media_type):
                try:
                    audio_fp = await compute_audio_fingerprint(media_url)
                    if audio_fp:
                        await conn.execute(
                            """
                            UPDATE media_fingerprints
                            SET audio_fingerprint = $2
                            WHERE observation_id = $1
                            """,
                            msg.observation_id,
                            json.dumps(audio_fp),
                        )
                        log.info("clip.audio_fingerprint_stored")
                except Exception as exc:
                    if "audio_fingerprint" in str(exc) and "does not exist" in str(exc):
                        log.debug("audio_fingerprint_column_missing")
                    else:
                        log.debug("audio_fingerprint_failed", error=str(exc))

            log.info("clip.fingerprint_stored")
            return True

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

        # Try common locations for media URLs in platform data
        if isinstance(data, dict):
            # Direct media_url field
            if "media_url" in data:
                return str(data["media_url"])
            # media array (X/Twitter pattern)
            media_list = data.get("media", [])
            if isinstance(media_list, list) and media_list:
                first = media_list[0]
                if isinstance(first, dict):
                    return first.get("url") or first.get("media_url")
                if isinstance(first, str):
                    return first
            # attachments (Reddit/Bluesky pattern)
            attachments = data.get("attachments", [])
            if isinstance(attachments, list) and attachments:
                first = attachments[0]
                if isinstance(first, dict):
                    return first.get("url")
                if isinstance(first, str):
                    return first
        return None

    @staticmethod
    def _guess_media_type(url: str) -> str:
        """Heuristic media type from URL extension."""
        lower = url.lower()
        if any(ext in lower for ext in (".mp4", ".webm", ".mov")):
            return "video"
        if any(ext in lower for ext in (".gif",)):
            return "gif"
        return "image"
