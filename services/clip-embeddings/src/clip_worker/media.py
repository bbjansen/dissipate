# SPDX-License-Identifier: AGPL-3.0-only
"""Media download helper with retry and URL dedup cache."""
from __future__ import annotations

import time
from collections import OrderedDict
from io import BytesIO
from typing import Optional, Tuple

import httpx
import structlog
from PIL import Image

logger = structlog.get_logger()

_TIMEOUT = httpx.Timeout(30.0, connect=10.0)
_MAX_RETRIES = 1

# ── URL dedup cache ──────────────────────────────────────────────────────
_CACHE_MAX_SIZE = 256
_CACHE_TTL_SECONDS = 300  # 5 minutes

# Stores url -> (timestamp, Image | None)
_download_cache: OrderedDict[str, Tuple[float, Optional[Image.Image]]] = OrderedDict()


def _cache_get(url: str) -> Tuple[bool, Optional[Image.Image]]:
    """Return (hit, image) from the TTL cache."""
    entry = _download_cache.get(url)
    if entry is None:
        return False, None
    ts, image = entry
    if time.monotonic() - ts > _CACHE_TTL_SECONDS:
        _download_cache.pop(url, None)
        return False, None
    _download_cache.move_to_end(url)
    return True, image


def _cache_put(url: str, image: Optional[Image.Image]) -> None:
    """Insert into the TTL cache, evicting oldest if at capacity."""
    _download_cache[url] = (time.monotonic(), image)
    _download_cache.move_to_end(url)
    while len(_download_cache) > _CACHE_MAX_SIZE:
        _download_cache.popitem(last=False)


async def download_image(url: str) -> Optional[Image.Image]:
    """Download an image from *url*, returning a PIL Image or None on failure.

    Retries once on transient errors.  Returns None on 404 or permanent
    failures so the caller can publish a failure event.

    Results are cached in-memory for 5 minutes to avoid re-downloading the
    same URL within a short window.
    """
    hit, cached_image = _cache_get(url)
    if hit:
        logger.debug("media.cache_hit", url=url)
        return cached_image

    attempt = 0
    last_error: Optional[Exception] = None

    async with httpx.AsyncClient(timeout=_TIMEOUT, follow_redirects=True) as client:
        while attempt <= _MAX_RETRIES:
            try:
                resp = await client.get(url)
                if resp.status_code == 404:
                    logger.warning("media.not_found", url=url)
                    _cache_put(url, None)
                    return None
                resp.raise_for_status()
                image = Image.open(BytesIO(resp.content)).convert("RGB")
                _cache_put(url, image)
                return image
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
    _cache_put(url, None)
    return None
