# SPDX-License-Identifier: AGPL-3.0-only
"""Pydantic models for Shield worker — incoming alerts and outgoing push messages."""
from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel, Field


# ── Enums ────────────────────────────────────────────────────────────────────


class ShieldAlertType(str, Enum):
    """Shield-specific alert types published to q.push.deliver."""

    BOT_FOLLOWER = "shield_bot_follower"
    CAMPAIGN_EXPOSURE = "shield_campaign_exposure"
    SUSPICIOUS_INTERACTION = "shield_suspicious_interaction"
    NEW_THREAT_FOLLOWER = "shield_new_threat_follower"
    GRAPH_SCAN_COMPLETE = "shield_graph_scan_complete"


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


# ── Minimum severity per alert type ──────────────────────────────────────────

ALERT_TYPE_MIN_SEVERITY: dict[ShieldAlertType, Severity] = {
    ShieldAlertType.BOT_FOLLOWER: Severity.MEDIUM,
    ShieldAlertType.CAMPAIGN_EXPOSURE: Severity.HIGH,
    ShieldAlertType.SUSPICIOUS_INTERACTION: Severity.MEDIUM,
    ShieldAlertType.NEW_THREAT_FOLLOWER: Severity.HIGH,
    ShieldAlertType.GRAPH_SCAN_COMPLETE: Severity.LOW,
}


# ── Incoming alert from q.alert.push ────────────────────────────────────────


class IncomingAlert(BaseModel):
    """Alert consumed from q.alert.push.

    Produced by the ML ensemble (score_update), campaign detection
    (campaign_detected), or graph features (edge alerts).
    """

    alert_type: str
    entity_type: str
    entity_id: str
    severity: str
    title: str = ""
    body: str = ""
    scores: dict[str, float] = Field(default_factory=dict)
    campaign: Optional[dict[str, Any]] = None


# ── Outgoing push message to q.push.deliver ─────────────────────────────────


class ShieldPushMessage(BaseModel):
    """Personalized push message published to q.push.deliver.

    One message per (user, alert) pair after dedup and preference checks.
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
