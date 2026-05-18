# SPDX-License-Identifier: AGPL-3.0-only
"""Media download helper with retry (shared logic, duplicated to keep workers independent)."""
from __future__ import annotations

from io import BytesIO
from typing import Optional

import httpx
import structlog
from PIL import Image

logger = structlog.get_logger()

_TIMEOUT = httpx.Timeout(30.0, connect=10.0)
_MAX_RETRIES = 1


async def download_image(url: str) -> Optional[Image.Image]:
    """Download an image from *url*, returning a PIL Image or None on failure.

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
                return Image.open(BytesIO(resp.content)).convert("RGB")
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
