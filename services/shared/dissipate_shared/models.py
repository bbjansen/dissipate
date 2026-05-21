# SPDX-License-Identifier: AGPL-3.0-only
"""
Pydantic v2 models shared between all Dissipate Python workers.
These mirror the TypeScript types in @dissipate/domain.
"""
from __future__ import annotations
from typing import Literal, Optional
from pydantic import BaseModel, Field

PlatformType = Literal[
    "x_twitter", "reddit", "facebook", "bluesky", "mastodon", "telegram",
    "threads", "instagram", "youtube", "tiktok",
]
ObsType = Literal[
    "post", "reply", "repost", "quote", "comment", "media", "thread", "poll"
]
# The API auth layer uses different vocabulary (free/pro/analyst/enterprise)
# which maps to these tiers. Tier 1 is local-only but included for completeness.
CollectorTier = Literal["tier1", "tier2", "tier3"]
SeverityType  = Literal["low", "medium", "high", "critical"]
AlertType     = Literal["score_update", "campaign_alert", "model_update"]
EntityType    = Literal["account", "observation", "campaign"]


class IngestRawMessage(BaseModel):
    """Message published to ingest.raw exchange from ingestion API."""
    platform:           PlatformType
    platform_post_id:   str = Field(min_length=1)
    platform_author_id: str = Field(min_length=1)
    observed_at:        str    # ISO 8601
    obs_type:           ObsType
    text_hash:          str
    text_length:        int    = Field(ge=0)
    text_excerpt:       Optional[str] = None
    language:           str   = "und"
    hashtags:           list[str] = Field(default_factory=list)
    urls:               list[str] = Field(default_factory=list)
    phash:              Optional[str] = None
    dhash:              Optional[str] = None
    stego_flag:         bool  = False
    stego_score:        Optional[float] = None
    collector_id:       str
    collector_tier:     CollectorTier
    trace_id:           Optional[str] = None   # OTEL W3C trace context


class AnalysisReadyMessage(BaseModel):
    """Message published to analysis.ready after dedup + trust gating."""
    observation_id:    str
    platform:          PlatformType
    analysis_stages:   list[str]    # e.g. ["graph_edges", "temporal", "cognitive"]
    priority:          int = Field(default=5, ge=1, le=10)
    trace_id:          Optional[str] = None
    # Transient text — carried in-flight for LLM enrichment, never persisted in DB
    text_excerpt:      Optional[str] = None
    text_length:       Optional[int] = None
    language:          Optional[str] = None


class ScoreEntry(BaseModel):
    account_pseudonym:  str   = Field(min_length=64, max_length=64)
    automation_score:   float = Field(ge=0.0, le=1.0)
    coordination_score: float = Field(ge=0.0, le=1.0)
    model_version:      str


class AlertTriggerMessage(BaseModel):
    """Message published to alerts.trigger exchange by any worker."""
    alert_type:  AlertType
    entity_type: EntityType
    entity_id:   str
    severity:    SeverityType
    scores:      dict[str, float]
    campaign:    Optional[dict] = None
    trace_id:    Optional[str]  = None
