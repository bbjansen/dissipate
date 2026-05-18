# SPDX-License-Identifier: AGPL-3.0-only
"""Pydantic models for worker events.

AnalysisReadyMessage is re-exported from dissipate_shared.
FeatureCompletedEvent is defined here per spec section 6.3.
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from dissipate_shared.models import AnalysisReadyMessage  # noqa: F401


class FeatureCompletedEvent(BaseModel):
    """Published to analysis.complete when a feature worker finishes."""

    observation_id: str
    worker: str  # 'graph' | 'temporal' | 'cognitive' | 'clip' | 'stego' | 'ml_score'
    platform: str
    completed_at: datetime
    success: bool
    error_message: Optional[str] = None
