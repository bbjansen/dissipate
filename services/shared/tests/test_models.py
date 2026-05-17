# SPDX-License-Identifier: AGPL-3.0-only
import pytest
from pydantic import ValidationError
from dissipate_shared.models import (
    IngestRawMessage,
    AnalysisReadyMessage,
    AlertTriggerMessage,
    ScoreEntry,
)

def test_ingest_raw_message_valid():
    msg = IngestRawMessage(
        platform="x_twitter",
        platform_post_id="a" * 64,
        platform_author_id="b" * 64,
        observed_at="2026-05-17T00:00:00Z",
        obs_type="post",
        text_hash="c" * 64,
        text_length=100,
        collector_id="uuid-collector",
        collector_tier="tier2",
    )
    assert msg.platform == "x_twitter"

def test_ingest_raw_message_rejects_invalid_platform():
    with pytest.raises(ValidationError):
        IngestRawMessage(
            platform="invalid_platform",
            platform_post_id="a" * 64,
            platform_author_id="b" * 64,
            observed_at="2026-05-17T00:00:00Z",
            obs_type="post",
            text_hash="c" * 64,
            text_length=100,
            collector_id="uuid",
            collector_tier="tier2",
        )

def test_score_entry_bounds():
    with pytest.raises(ValidationError):
        ScoreEntry(
            account_pseudonym="a" * 64,
            automation_score=1.5,   # out of range
            coordination_score=0.5,
            model_version="1.0.0",
        )

def test_alert_trigger_message():
    msg = AlertTriggerMessage(
        alert_type="campaign_alert",
        entity_type="campaign",
        entity_id="uuid-campaign",
        severity="high",
        scores={"automation": 0.9, "coordination": 0.8},
    )
    assert msg.severity == "high"
