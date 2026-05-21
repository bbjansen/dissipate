# SPDX-License-Identifier: AGPL-3.0-only
"""Pydantic models for the Radar worker — incoming alerts, watchlist items, and outgoing push messages."""
from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel, Field


# ── Enums ────────────────────────────────────────────────────────────────────


class RadarAlertType(str, Enum):
    """Radar-specific alert types published to q.push.deliver."""

    VOLUME_SPIKE = "radar_volume_spike"
    SENTIMENT_SHIFT = "radar_sentiment_shift"
    COORDINATION_SPIKE = "radar_coordination_spike"
    ACCOUNT_FLAGGED = "radar_account_flagged"


class Severity(str, Enum):
    """Alert severity levels with comparable ordering."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"

    @property
    def rank(self) -> int:
        return {"low": 0, "medium": 1, "high": 2, "critical": 3}[self.value]

    def meets_threshold(self, threshold: Severity) -> bool:
        """Return True if this severity is >= the given threshold."""
        return self.rank >= threshold.rank


# ── Minimum severity per radar alert type ────────────────────────────────────

ALERT_TYPE_MIN_SEVERITY: dict[RadarAlertType, Severity] = {
    RadarAlertType.VOLUME_SPIKE: Severity.MEDIUM,
    RadarAlertType.SENTIMENT_SHIFT: Severity.MEDIUM,
    RadarAlertType.COORDINATION_SPIKE: Severity.HIGH,
    RadarAlertType.ACCOUNT_FLAGGED: Severity.MEDIUM,
}


# ── Incoming alert from q.radar.evaluate ─────────────────────────────────────


class IncomingAlert(BaseModel):
    """Alert consumed from q.radar.evaluate.

    Same schema as Shield's IncomingAlert — produced by the ML ensemble
    (score_update) or campaign detection (campaign_detected).
    """

    alert_type: str
    entity_type: str
    entity_id: str
    severity: str
    title: str = ""
    body: str = ""
    scores: dict[str, float] = Field(default_factory=dict)
    campaign: Optional[dict[str, Any]] = None
    trace_id: Optional[str] = None


# ── Watchlist item (loaded from radar_watchlists table) ──────────────────────


class WatchlistItem(BaseModel):
    """A single watchlist entry for a user."""

    id: str
    user_id: str
    item_type: str              # 'hashtag' | 'keyword' | 'account'
    item_value: str             # '#climatescam' | 'vaccine mandate' | 'hashed_author_id'
    label: Optional[str] = None
    enabled: bool = True
    min_severity: str = "medium"
    track_sentiment: bool = False
    volume_threshold: float = 3.0


# ── Outgoing push message to q.push.deliver ──────────────────────────────────


class RadarPushMessage(BaseModel):
    """Personalized push message published to q.push.deliver.

    One message per (user, radar event) pair after dedup and preference checks.
    """

    user_id: str
    alert_type: str
    severity: str
    title: str
    body: str
    entity_id: str
    entity_type: str
    action_url: str
    channels: list[str] = Field(default_factory=lambda: ["web_push", "extension"])
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
