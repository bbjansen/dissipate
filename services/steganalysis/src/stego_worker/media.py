# SPDX-License-Identifier: AGPL-3.0-only
"""Media download helper with retry (shared logic, duplicated to keep workers independent)."""
from __future__ import annotations

from io import BytesIO
from typing import NamedTuple, Optional

import httpx
import structlog
from PIL import Image

logger = structlog.get_logger()

_TIMEOUT = httpx.Timeout(30.0, connect=10.0)
_MAX_RETRIES = 1


class DownloadedImage(NamedTuple):
    """An image together with its raw bytes (needed for JPEG DCT analysis)."""

    image: Image.Image
    raw_bytes: bytes
    is_jpeg: bool


async def download_image(url: str) -> Optional[DownloadedImage]:
    """Download an image from *url*, returning image data or None on failure.

    Returns a ``DownloadedImage`` containing the PIL Image, the raw response
    bytes, and a flag indicating whether the source is JPEG.

    Retries once on transient errors.  Returns None on 404 or permanent
    failures so the caller can publish a failure event.
    """
    attempt = 0
    last_error: Optional[Exception] = None

    async with httpx.AsyncClient(timeout=_TIMEOUT, follow_redirects=True) as client:
        while attempt <= _MAX_RETRIES:
            try:
                resp = await client.get(url)
                if resp.status_code == 404:
                    logger.warning("media.not_found", url=url)
                    return None
                resp.raise_for_status()

                raw = resp.content
                pil_image = Image.open(BytesIO(raw))
                is_jpeg = pil_image.format in ("JPEG", "MPO")
                pil_image = pil_image.convert("RGB")

                return DownloadedImage(
                    image=pil_image,
                    raw_bytes=raw,
                    is_jpeg=is_jpeg,
                )
            except (httpx.HTTPStatusError, httpx.TransportError) as exc:
                last_error = exc
                attempt += 1
                logger.warning(
                    "media.download_retry",
                    url=url,
                    attempt=attempt,
                    error=str(exc),
                )

    logger.error("media.download_failed", url=url, error=str(last_error))
    return None
