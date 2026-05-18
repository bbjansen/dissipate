# SPDX-License-Identifier: AGPL-3.0-only
"""Tests for the OpenAI-compatible LLM provider and response parsing."""
from __future__ import annotations

import json

import pytest

from cognitive_worker.llm.openai_provider import OpenAICompatibleProvider
from cognitive_worker.llm.provider import LLMProviderError


def _valid_enrichment() -> dict:
    return {
        "narrative_category": "election_integrity",
        "emotional_valence": "fear",
        "cc_sentiment": "negative",
        "tone_labels": ["urgent", "conspiratorial"],
        "authenticity_signals": ["template_phrasing"],
        "key_claims": ["Voting machines were hacked"],
        "cc_who": "Anonymous account",
        "cc_what": "Claims about election fraud",
        "cc_about_whom": "Election officials",
        "cc_citing": "",
        "manipulation_tactics": ["fear_mongering"],
        "scam_indicators": ["none"],
        "urgency_level": "high",
        "threat_level": "implicit",
        "harm_type": ["incitement"],
        "language_quality": "native",
        "linguistic_markers": ["excessive_caps"],
        "narrative_sub": "conspiracy",
        "target_demographic": "political_right",
        "call_to_action": "share",
        "threat_actor_type": "troll_farm",
        "source_credibility": "unverifiable",
        "coordination_hints": ["astroturf_language"],
        "claim_verifiability": "unverifiable",
    }


class TestOpenAIParsing:
    def test_parse_valid_json(self) -> None:
        data = _valid_enrichment()
        raw = json.dumps(data)
        result = OpenAICompatibleProvider._parse_response(raw)
        assert result == data

    def test_parse_json_with_markdown_fences(self) -> None:
        data = _valid_enrichment()
        raw = f"```json\n{json.dumps(data)}\n```"
        result = OpenAICompatibleProvider._parse_response(raw)
        assert result == data

    def test_parse_invalid_json_raises(self) -> None:
        with pytest.raises(LLMProviderError, match="invalid JSON"):
            OpenAICompatibleProvider._parse_response("not json at all")

    def test_parse_missing_keys_raises(self) -> None:
        with pytest.raises(LLMProviderError, match="missing keys"):
            OpenAICompatibleProvider._parse_response('{"only_one_key": "value"}')

    def test_parse_partial_keys_raises(self) -> None:
        partial = {"narrative_category": "other", "cc_sentiment": "neutral"}
        with pytest.raises(LLMProviderError, match="missing keys"):
            OpenAICompatibleProvider._parse_response(json.dumps(partial))

    def test_parse_empty_string_raises(self) -> None:
        with pytest.raises(LLMProviderError, match="invalid JSON"):
            OpenAICompatibleProvider._parse_response("")


class TestOpenAIProviderInit:
    def test_missing_api_key_raises(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("OPENAI_API_KEY", raising=False)
        with pytest.raises(LLMProviderError, match="OPENAI_API_KEY not set"):
            OpenAICompatibleProvider()

    def test_default_model(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("OPENAI_API_KEY", "test-key")
        monkeypatch.delenv("OPENAI_BASE_URL", raising=False)
        monkeypatch.delenv("OPENAI_MODEL", raising=False)
        provider = OpenAICompatibleProvider()
        assert provider._model == "gpt-4.1-nano"

    def test_custom_model(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("OPENAI_API_KEY", "test-key")
        monkeypatch.setenv("OPENAI_MODEL", "llama-3.1-8b-instant")
        provider = OpenAICompatibleProvider()
        assert provider._model == "llama-3.1-8b-instant"

    def test_groq_label(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("OPENAI_API_KEY", "gsk_test")
        monkeypatch.setenv("OPENAI_BASE_URL", "https://api.groq.com/openai/v1")
        provider = OpenAICompatibleProvider()
        assert provider._provider_label == "groq"

    def test_cerebras_label(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("OPENAI_API_KEY", "csk_test")
        monkeypatch.setenv("OPENAI_BASE_URL", "https://api.cerebras.ai/v1")
        provider = OpenAICompatibleProvider()
        assert provider._provider_label == "cerebras"

    def test_openrouter_label(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("OPENAI_API_KEY", "sk-or-test")
        monkeypatch.setenv("OPENAI_BASE_URL", "https://openrouter.ai/api/v1")
        provider = OpenAICompatibleProvider()
        assert provider._provider_label == "openrouter"

    def test_default_openai_label(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
        monkeypatch.delenv("OPENAI_BASE_URL", raising=False)
        provider = OpenAICompatibleProvider()
        assert provider._provider_label == "openai"
