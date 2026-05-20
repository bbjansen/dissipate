# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for the LLM provider system — parsing, pool, and circuit breaker."""
from __future__ import annotations

import json

import pytest

from cognitive_worker.llm.pool import _parse_response, ProviderPool, _Slot, CIRCUIT_OPEN_THRESHOLD
from cognitive_worker.llm.provider import LLMProvider, LLMProviderError
from cognitive_worker.llm.pricing import LLMResult, calculate_costs, FLAT_RATE_PROVIDERS


def _valid_enrichment() -> dict:
    return {
        # Narrative
        "narrative_domain": "election",
        "narrative_topic": "voter_fraud",
        # Core
        "emotional_valence": "fear",
        "cc_sentiment": "negative",
        "tone_labels": ["urgent", "conspiratorial"],
        "authenticity_signals": ["template_phrasing"],
        "key_claims": ["Voting machines were hacked"],
        "cc_who": "Anonymous account",
        "cc_what": "Claims about election fraud",
        "cc_about_whom": "Election officials",
        "cc_citing": "",
        # Manipulation
        "manipulation_tactics": ["fear_mongering"],
        "scam_indicators": ["none"],
        "urgency_level": "high",
        # Criminal
        "criminal_indicators": ["none"],
        "criminal_severity": "none",
        "exploitation_vectors": ["none"],
        # Covert
        "covert_communication": ["none"],
        "covert_confidence": "none",
        # Threat & Harm
        "threat_level": "implicit",
        "harm_type": ["incitement"],
        # Content
        "content_format": "text_only",
        "media_manipulation": ["none"],
        "virality_indicators": ["none"],
        # Language
        "language_quality": "native",
        "linguistic_markers": ["excessive_caps"],
        # Targeting
        "target_demographic": "political_right",
        "call_to_action": "share",
        "target_vulnerability": ["none"],
        # Actor
        "threat_actor_type": "troll_farm",
        "actor_sophistication": "semi_organized",
        "actor_motivation": ["political_influence"],
        "actor_resources": "funded_operation",
        # Campaign
        "temporal_pattern": "none",
        "campaign_lifecycle": "none",
        "influence_mechanism": ["none"],
        # OpSec
        "opsec_level": "none",
        "evasion_tactics": ["none"],
        # Coordination
        "coordination_hints": ["astroturf_language"],
        # Credibility
        "source_credibility": "unverifiable",
        "claim_verifiability": "unverifiable",
        # Entities
        "extracted_entities": [],
        # Demographics
        "author_age_range": "unknown",
        "author_gender_signals": "unknown",
        "author_socioeconomic": "unknown",
        "author_education_level": "unknown",
        "cultural_identity_signals": ["none"],
        "religious_signals": "none",
        "geographic_signals": "unknown",
        # Subculture
        "subculture_indicators": ["none"],
        "emoji_coded_signals": ["none"],
        "radicalization_stage": "none",
    }


class TestResponseParsing:
    def test_parse_valid_json(self) -> None:
        data = _valid_enrichment()
        raw = json.dumps(data)
        result = _parse_response(raw, set())
        assert result == data

    def test_parse_json_with_markdown_fences(self) -> None:
        data = _valid_enrichment()
        raw = f"```json\n{json.dumps(data)}\n```"
        result = _parse_response(raw, set())
        assert result == data

    def test_parse_invalid_json_raises(self) -> None:
        with pytest.raises(LLMProviderError, match="Invalid JSON"):
            _parse_response("not json at all", set())

    def test_parse_missing_keys_raises(self) -> None:
        with pytest.raises(LLMProviderError, match="missing keys"):
            _parse_response('{"only_one_key": "value"}', set())

    def test_parse_with_required_keys_subset(self) -> None:
        raw = json.dumps({"narrative_domain": "other", "cc_sentiment": "neutral"})
        result = _parse_response(raw, {"narrative_domain", "cc_sentiment"})
        assert result["narrative_domain"] == "other"

    def test_parse_empty_string_raises(self) -> None:
        with pytest.raises(LLMProviderError, match="Invalid JSON"):
            _parse_response("", set())


class TestCircuitBreaker:
    def test_slot_starts_available(self) -> None:
        slot = _Slot(provider=_make_fake_provider("test"), tier="triage", max_tokens=512)
        assert slot.is_available()
        assert not slot.circuit_open

    def test_circuit_opens_after_threshold(self) -> None:
        slot = _Slot(provider=_make_fake_provider("test"), tier="triage", max_tokens=512)
        for _ in range(CIRCUIT_OPEN_THRESHOLD):
            slot.record_failure()
        assert slot.circuit_open
        assert not slot.is_available()

    def test_circuit_closes_on_success(self) -> None:
        slot = _Slot(provider=_make_fake_provider("test"), tier="triage", max_tokens=512)
        for _ in range(CIRCUIT_OPEN_THRESHOLD):
            slot.record_failure()
        assert slot.circuit_open
        slot.record_success()
        assert not slot.circuit_open
        assert slot.failures == 0

    def test_circuit_allows_probe_after_interval(self) -> None:
        slot = _Slot(provider=_make_fake_provider("test"), tier="triage", max_tokens=512)
        for _ in range(CIRCUIT_OPEN_THRESHOLD):
            slot.record_failure()
        assert not slot.is_available()
        # Simulate time passing
        slot.circuit_opened_at -= 120  # 2 minutes ago
        assert slot.is_available()


class TestProviderPool:
    def test_empty_pool_raises_on_is_empty(self) -> None:
        pool = ProviderPool()
        assert pool.is_empty

    def test_add_provider_both_tiers(self) -> None:
        pool = ProviderPool()
        pool.add(_make_fake_provider("test"), tier="both", max_tokens=1024)
        assert not pool.is_empty
        assert len(pool._triage_slots) == 1
        assert len(pool._full_slots) == 1

    def test_add_provider_single_tier(self) -> None:
        pool = ProviderPool()
        pool.add(_make_fake_provider("triage-only"), tier="triage", max_tokens=512)
        pool.add(_make_fake_provider("full-only"), tier="full", max_tokens=2048)
        assert len(pool._triage_slots) == 1
        assert len(pool._full_slots) == 1
        assert pool._triage_slots[0].name == "triage-only"
        assert pool._full_slots[0].name == "full-only"


class _FakeProvider(LLMProvider):
    """Minimal provider for unit tests."""

    def __init__(self, name: str) -> None:
        self._name = name

    @property
    def name(self) -> str:
        return self._name

    async def complete(
        self,
        messages: list[dict],
        max_tokens: int = 1024,
        temperature: float = 0.1,
        json_mode: bool = True,
    ) -> LLMResult:
        return LLMResult(text="{}", input_tokens=10, output_tokens=5, model="fake")

    async def close(self) -> None:
        pass


def _make_fake_provider(name: str) -> _FakeProvider:
    return _FakeProvider(name)


class TestPricing:
    def test_flat_rate_provider_zero_real_cost(self) -> None:
        real, imputed = calculate_costs("claude/sonnet-4", "claude-sonnet-4", 1000, 500)
        assert real == 0.0
        assert imputed > 0

    def test_openai_real_cost_equals_imputed(self) -> None:
        real, imputed = calculate_costs("openai/gpt-4.1-nano", "gpt-4.1-nano", 1000, 500)
        assert real == imputed
        assert real > 0

    def test_unknown_model_zero_cost(self) -> None:
        real, imputed = calculate_costs("unknown/model", "unknown", 1000, 500)
        assert real == 0.0
        assert imputed == 0.0
