# SPDX-License-Identifier: AGPL-3.0-only
"""Redis-based deduplication for Radar alerts.

Prevents the same (user_id, alert_type, watchlist_item_id) combination from
generating a push notification more than once within a configurable
time window (default: 30 minutes).
"""
from __future__ import annotations

import redis.asyncio as redis
import structlog

log = structlog.get_logger()

KEY_PREFIX = "radar:dedup"


class RadarDedup:
    """Deduplication gate backed by Redis TTL keys."""

    def __init__(self, redis_client: redis.Redis, window_seconds: int = 1800) -> None:
        self._redis = redis_client
        self._window = window_seconds

    def _build_key(self, user_id: str, alert_type: str, item_id: str) -> str:
        """Build a deterministic Redis key for the dedup tuple."""
        return f"{KEY_PREFIX}:{user_id}:{alert_type}:{item_id}"

    async def is_duplicate(
        self, user_id: str, alert_type: str, item_id: str
    ) -> bool:
        """Check if this alert was already sent within the dedup window.

        Uses atomic SET NX EX — returns True if the key was set (not a duplicate),
        or None if the key already existed (duplicate).

        Returns True if this is a duplicate (should be suppressed).
        """
        key = self._build_key(user_id, alert_type, item_id)

        result = await self._redis.set(key, "1", ex=self._window, nx=True)
        if result is None:
            log.debug("dedup.suppressed", user_id=user_id, alert_type=alert_type, item_id=item_id)
            return True

        return False
