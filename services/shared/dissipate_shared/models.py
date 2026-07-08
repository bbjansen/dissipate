# SPDX-License-Identifier: AGPL-3.0-only
"""
Pydantic v2 models shared between all Dissipate Python workers.
These mirror the TypeScript types in @dissipate/domain.

All models are declared with ``extra='forbid'`` so unknown fields raise
``ValidationError`` rather than being silently accepted.  This blocks
attackers from smuggling fields past Pydantic into downstream code that
uses ``.dict()`` or ``.model_dump()`` and consumes ``body.get(key)``.

Free-text fields use length caps proportional to their semantic role to
bound LLM cost and DB storage when a downstream consumer relays the
payload into a prompt or query parameter.
"""
from __future__ import annotations
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

# Text excerpt size limit.  Larger than this is almost certainly an
# attempt to drive up LLM cost or exhaust the cognitive worker's batch
# memory.  Worker-shared.validation enforces a 256 KiB outer envelope
# as a second line of defence.
_MAX_TEXT_EXCERPT = 50_000

PlatformType = Literal[
    "x_twitter", "reddit", "facebook", "bluesky", "mastodon", "telegram",
    "threads", "instagram", "youtube", "tiktok", "other",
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

    model_config = ConfigDict(extra="forbid")

    platform:           PlatformType
    platform_post_id:   str = Field(min_length=1, max_length=128)
    platform_author_id: str = Field(min_length=1, max_length=128)
    observed_at:        str = Field(max_length=64)    # ISO 8601
    obs_type:           ObsType
    text_hash:          str = Field(max_length=128)
    text_length:        int    = Field(ge=0, le=_MAX_TEXT_EXCERPT)
    text_excerpt:       Optional[str] = Field(default=None, max_length=_MAX_TEXT_EXCERPT)
    language:           str   = Field(default="und", max_length=16)
    hashtags:           list[str] = Field(default_factory=list, max_length=512)
    urls:               list[str] = Field(default_factory=list, max_length=512)
    phash:              Optional[str] = Field(default=None, max_length=128)
    dhash:              Optional[str] = Field(default=None, max_length=128)
    stego_flag:         bool  = False
    stego_score:        Optional[float] = Field(default=None, ge=0.0, le=1.0)
    collector_id:       str = Field(max_length=128)
    collector_tier:     CollectorTier
    trace_id:           Optional[str] = Field(default=None, max_length=128)


class AnalysisReadyMessage(BaseModel):
    """Message published to analysis.ready after dedup + trust gating."""

    model_config = ConfigDict(extra="forbid")

    observation_id:    str = Field(max_length=128)
    platform:          PlatformType
    analysis_stages:   list[str] = Field(max_length=32)    # e.g. ["graph_edges", "temporal", "cognitive"]
    priority:          int = Field(default=5, ge=1, le=10)
    trace_id:          Optional[str] = Field(default=None, max_length=128)
    # Transient text — carried in-flight for LLM enrichment, never persisted in DB
    text_excerpt:      Optional[str] = Field(default=None, max_length=_MAX_TEXT_EXCERPT)
    text_length:       Optional[int] = Field(default=None, ge=0, le=_MAX_TEXT_EXCERPT)
    language:          Optional[str] = Field(default=None, max_length=16)


class ScoreEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    account_pseudonym:  str   = Field(min_length=64, max_length=64)
    automation_score:   float = Field(ge=0.0, le=1.0)
    coordination_score: float = Field(ge=0.0, le=1.0)
    model_version:      str   = Field(max_length=64)


class AlertTriggerMessage(BaseModel):
    """Message published to alerts.trigger exchange by any worker."""

    model_config = ConfigDict(extra="forbid")

    alert_type:  AlertType
    entity_type: EntityType
    entity_id:   str = Field(max_length=128)
    severity:    SeverityType
    scores:      dict[str, float]
    campaign:    Optional[dict] = None
    trace_id:    Optional[str]  = Field(default=None, max_length=128)
