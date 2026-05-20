# SPDX-License-Identifier: AGPL-3.0-only
"""Radar watchlist matching — resolves which users should be alerted.

For score_update alerts: match entity_id against account-type watchlist items.
For campaign_detected alerts: fetch campaign member IDs, match against account
watchlist items. Filters out disabled items and items below severity threshold.
"""
from __future__ import annotations

from typing import Any

import asyncpg
import structlog

from .models import IncomingAlert, Severity, WatchlistItem

log = structlog.get_logger()

# ── SQL Queries ──────────────────────────────────────────────────────────────

# Reverse lookup: which users are watching this account?
WATCHERS_BY_ACCOUNT_SQL = """
SELECT id, user_id, item_type, item_value, label, enabled,
       min_severity, track_sentiment, volume_threshold
FROM radar_watchlists
WHERE item_type = 'account' AND item_value = $1
"""

# Match campaign members against account watchlists
WATCHERS_BY_ACCOUNTS_SQL = """
SELECT id, user_id, item_type, item_value, label, enabled,
       min_severity, track_sentiment, volume_threshold
FROM radar_watchlists
WHERE item_type = 'account' AND item_value = ANY($1)
"""

# Fetch campaign member IDs
CAMPAIGN_MEMBERS_SQL = """
SELECT member_account_ids
FROM cd_campaigns
WHERE id = $1::uuid
"""

# Fetch all active watchlist items by type (for periodic polling)
ACTIVE_ITEMS_BY_TYPE_SQL = """
SELECT id, user_id, item_type, item_value, label, enabled,
       min_severity, track_sentiment, volume_threshold
FROM radar_watchlists
WHERE item_type = $1 AND enabled = true
"""


def _row_to_item(row: dict) -> WatchlistItem:
    """Convert a database row dict to a WatchlistItem model."""
    return WatchlistItem(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        item_type=row["item_type"],
        item_value=row["item_value"],
        label=row.get("label"),
        enabled=row.get("enabled", True),
        min_severity=row.get("min_severity", "medium"),
        track_sentiment=row.get("track_sentiment", False),
        volume_threshold=row.get("volume_threshold", 3.0),
    )


def _severity_passes(alert_severity: str, min_severity: str) -> bool:
    """Check if the alert severity meets or exceeds the watchlist item's minimum."""
    try:
        sev = Severity(alert_severity)
        threshold = Severity(min_severity)
        return sev.meets_threshold(threshold)
    except ValueError:
        return True  # Allow through if severity is unrecognized


class RadarMatcher:
    """Matches incoming alerts and periodic detections against user watchlists."""

    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    async def match_alert(self, alert: IncomingAlert) -> list[dict[str, Any]]:
        """Match an incoming alert against watchlists. Returns match dicts."""
        if alert.alert_type == "score_update":
            return await self._match_score_update(alert)
        elif alert.alert_type == "campaign_detected":
            return await self._match_campaign(alert)
        else:
            log.debug("radar_matcher.unknown_alert_type", alert_type=alert.alert_type)
            return []

    async def _match_score_update(self, alert: IncomingAlert) -> list[dict[str, Any]]:
        """Match a score_update against account-type watchlist items."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(WATCHERS_BY_ACCOUNT_SQL, alert.entity_id)

        results = []
        for row in rows:
            item = _row_to_item(row)
            if not item.enabled:
                continue
            if not _severity_passes(alert.severity, item.min_severity):
                continue
            results.append({
                "watchlist_item": item,
                "radar_alert_type": "radar_account_flagged",
            })

        log.info(
            "radar_matcher.score_update",
            entity_id=alert.entity_id,
            matched_watchers=len(results),
        )
        return results

    async def _match_campaign(self, alert: IncomingAlert) -> list[dict[str, Any]]:
        """Match a campaign_detected alert by cross-referencing campaign members."""
        campaign_id = alert.entity_id
        if alert.campaign and "campaign_id" in alert.campaign:
            campaign_id = alert.campaign["campaign_id"]

        async with self._pool.acquire() as conn:
            member_ids = await conn.fetchval(CAMPAIGN_MEMBERS_SQL, campaign_id)

        if not member_ids:
            log.info("radar_matcher.campaign_no_members", campaign_id=campaign_id)
            return []

        async with self._pool.acquire() as conn:
            rows = await conn.fetch(WATCHERS_BY_ACCOUNTS_SQL, member_ids)

        results = []
        seen_users: set[str] = set()
        for row in rows:
            item = _row_to_item(row)
            if not item.enabled:
                continue
            if not _severity_passes(alert.severity, item.min_severity):
                continue
            # Deduplicate: one alert per user per campaign
            if item.user_id in seen_users:
                continue
            seen_users.add(item.user_id)
            results.append({
                "watchlist_item": item,
                "radar_alert_type": "radar_coordination_spike",
            })

        log.info(
            "radar_matcher.campaign",
            campaign_id=campaign_id,
            total_members=len(member_ids),
            matched_watchers=len(results),
        )
        return results

    async def get_active_items(self, item_type: str) -> list[WatchlistItem]:
        """Fetch all enabled watchlist items of a given type (for periodic polling)."""
        async with self._pool.acquire() as conn:
            rows = await conn.fetch(ACTIVE_ITEMS_BY_TYPE_SQL, item_type)
        return [_row_to_item(row) for row in rows]
