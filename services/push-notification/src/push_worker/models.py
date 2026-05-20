"""Pydantic models for push notification messages and subscriptions."""
from __future__ import annotations

from enum import Enum
from typing import Optional

from pydantic import BaseModel


class Severity(str, Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class PushMessage(BaseModel):
    user_id: str
    alert_type: str
    severity: Severity
    title: str
    body: str
    entity_id: Optional[str] = None
    entity_type: Optional[str] = None
    action_url: Optional[str] = None
    channels: list[str] = ["web_push"]
    metadata: dict = {}
    created_at: str


class WebPushSubscription(BaseModel):
    endpoint: str
    p256dh: str
    auth: str
    user_id: str
    severity_floor: Severity = Severity.medium
    categories: dict = {}
