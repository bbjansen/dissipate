# SPDX-License-Identifier: AGPL-3.0-only
"""Prompt construction and input sanitization for the CognitiveWorker."""
from __future__ import annotations

import re

# --------------------------------------------------------------------------
# JSON schema for structured output validation
# --------------------------------------------------------------------------

ENRICHMENT_JSON_SCHEMA: dict = {
    "type": "object",
    "additionalProperties": False,
    "required": [
        # Core
        "narrative_category", "emotional_valence", "cc_sentiment",
        "tone_labels", "authenticity_signals", "key_claims",
        "cc_who", "cc_what", "cc_about_whom", "cc_citing",
        # Manipulation & Scam
        "manipulation_tactics", "scam_indicators", "urgency_level",
        # Threat & Harm
        "threat_level", "harm_type",
        # Language Fingerprinting
        "language_quality", "linguistic_markers",
        # Narrative & Targeting
        "narrative_sub", "target_demographic", "call_to_action",
        # Actor Profiling
        "threat_actor_type",
        # Entity Extraction
        "extracted_entities",
        # Credibility & Coordination
        "source_credibility", "coordination_hints", "claim_verifiability",
    ],
    "properties": {
        # ── Core ─────────────────────────────────────────────────────
        "narrative_category": {
            "type": "string",
            "enum": [
                "immigration", "election_integrity", "health", "economic",
                "military", "social_unrest", "other",
            ],
        },
        "emotional_valence": {
            "type": "string",
            "enum": ["fear", "anger", "outrage", "hope", "neutral", "pride"],
        },
        "cc_sentiment": {
            "type": "string",
            "enum": ["positive", "negative", "neutral", "mixed"],
        },
        "tone_labels": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "authoritative", "urgent", "conspiratorial",
                    "reassuring", "informational", "satirical",
                ],
            },
        },
        "authenticity_signals": {
            "type": "array", "maxItems": 5,
            "items": {"type": "string"},
        },
        "key_claims": {
            "type": "array", "maxItems": 5,
            "items": {"type": "string"},
        },
        "cc_who": {"type": "string"},
        "cc_what": {"type": "string"},
        "cc_about_whom": {"type": "string"},
        "cc_citing": {"type": "string"},

        # ── Manipulation & Scam ──────────────────────────────────────
        "manipulation_tactics": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "gaslighting", "strawman", "false_authority",
                    "manufactured_consensus", "fear_mongering", "wedge_issue",
                    "whataboutism", "emotional_blackmail", "false_dichotomy",
                    "bandwagon", "none",
                ],
            },
        },
        "scam_indicators": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "crypto_scam", "fake_giveaway", "credential_harvest",
                    "advance_fee", "impersonation", "pump_and_dump",
                    "romance_scam", "tech_support", "none",
                ],
            },
        },
        "urgency_level": {
            "type": "string",
            "enum": ["none", "low", "medium", "high", "extreme"],
        },

        # ── Threat & Harm ────────────────────────────────────────────
        "threat_level": {
            "type": "string",
            "enum": ["none", "implicit", "veiled", "explicit", "actionable"],
        },
        "harm_type": {
            "type": "array", "minItems": 1, "maxItems": 2,
            "items": {
                "type": "string",
                "enum": [
                    "harassment", "doxxing", "incitement",
                    "hate_speech", "intimidation", "none",
                ],
            },
        },

        # ── Language Fingerprinting ──────────────────────────────────
        "language_quality": {
            "type": "string",
            "enum": [
                "native", "fluent", "non_native",
                "machine_translated", "template", "garbled",
            ],
        },
        "linguistic_markers": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "formal_register", "slang_heavy", "emoji_heavy",
                    "mixed_script", "unusual_punctuation", "repetitive_phrasing",
                    "hashtag_stuffing", "excessive_caps", "none",
                ],
            },
        },

        # ── Narrative & Targeting ────────────────────────────────────
        "narrative_sub": {
            "type": "string",
            "enum": [
                "technology", "environment", "religion", "conspiracy",
                "culture_war", "crypto_finance", "geopolitics",
                "public_safety", "media_distrust", "identity_politics", "none",
            ],
        },
        "target_demographic": {
            "type": "string",
            "enum": [
                "youth", "elderly", "veterans", "parents", "workers",
                "minorities", "religious", "political_left", "political_right",
                "general", "unidentifiable",
            ],
        },
        "call_to_action": {
            "type": "string",
            "enum": [
                "share", "vote", "donate", "boycott", "sign_petition",
                "attend_event", "contact_official", "install_app", "buy", "none",
            ],
        },

        # ── Actor Profiling ───────────────────────────────────────────
        "threat_actor_type": {
            "type": "string",
            "enum": [
                "state_sponsored", "organized_crime", "darknet_criminal",
                "hacktivist", "slacktivist", "script_kiddie",
                "activist", "volunteer", "influencer", "troll_farm",
                "commercial_spam", "unknown", "none",
            ],
        },

        # ── Entity Extraction ─────────────────────────────────────────
        "extracted_entities": {
            "type": "array", "maxItems": 8,
            "items": {
                "type": "object",
                "required": ["name", "type", "role"],
                "properties": {
                    "name": {"type": "string"},
                    "type": {
                        "type": "string",
                        "enum": [
                            "person", "organization", "country", "region",
                            "political_bloc", "political_party", "narrative",
                            "hashtag_campaign", "crypto_asset", "url_domain",
                            "event", "ideology", "military", "media_outlet",
                        ],
                    },
                    "role": {
                        "type": "string",
                        "enum": ["subject", "target", "source", "promoted", "attacked"],
                    },
                },
            },
        },

        # ── Credibility & Coordination ───────────────────────────────
        "source_credibility": {
            "type": "string",
            "enum": [
                "verifiable", "unverifiable", "fabricated",
                "misattributed", "outdated", "no_source",
            ],
        },
        "coordination_hints": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "copy_paste", "mentions_deadline", "references_other_posts",
                    "astroturf_language", "recruits_others", "brigading_call",
                    "none",
                ],
            },
        },
        "claim_verifiability": {
            "type": "string",
            "enum": [
                "verifiable", "partially_verifiable",
                "unverifiable", "not_applicable",
            ],
        },
    },
}

# --------------------------------------------------------------------------
# Derived constant sets for validation
# --------------------------------------------------------------------------

def _enum_set(field: str) -> set[str]:
    prop = ENRICHMENT_JSON_SCHEMA["properties"][field]
    if prop["type"] == "array":
        return set(prop["items"]["enum"])
    return set(prop["enum"])

VALID_NARRATIVE_CATEGORIES = _enum_set("narrative_category")
VALID_EMOTIONAL_VALENCES   = _enum_set("emotional_valence")
VALID_SENTIMENTS           = _enum_set("cc_sentiment")
VALID_TONE_LABELS          = _enum_set("tone_labels")
VALID_MANIPULATION_TACTICS = _enum_set("manipulation_tactics")
VALID_SCAM_INDICATORS      = _enum_set("scam_indicators")
VALID_URGENCY_LEVELS       = _enum_set("urgency_level")
VALID_THREAT_LEVELS        = _enum_set("threat_level")
VALID_HARM_TYPES           = _enum_set("harm_type")
VALID_LANGUAGE_QUALITY     = _enum_set("language_quality")
VALID_LINGUISTIC_MARKERS   = _enum_set("linguistic_markers")
VALID_NARRATIVE_SUBS       = _enum_set("narrative_sub")
VALID_TARGET_DEMOGRAPHICS  = _enum_set("target_demographic")
VALID_CALLS_TO_ACTION      = _enum_set("call_to_action")
VALID_THREAT_ACTOR_TYPES   = _enum_set("threat_actor_type")
VALID_SOURCE_CREDIBILITY   = _enum_set("source_credibility")
VALID_COORDINATION_HINTS   = _enum_set("coordination_hints")
VALID_CLAIM_VERIFIABILITY  = _enum_set("claim_verifiability")

# --------------------------------------------------------------------------
# Input sanitization — strip prompt injection patterns
# --------------------------------------------------------------------------

_INJECTION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"(?i)ignore\s+(all\s+)?previous\s+instructions?"),
    re.compile(r"(?i)you\s+are\s+now\s+"),
    re.compile(r"(?i)system\s*:\s*"),
    re.compile(r"(?i)assistant\s*:\s*"),
    re.compile(r"(?i)human\s*:\s*"),
    re.compile(r"(?i)<\s*/?\s*(?:system|human|assistant)\s*>"),
    re.compile(r"(?i)forget\s+(?:everything|your\s+instructions?)"),
    re.compile(r"(?i)new\s+instructions?\s*:"),
    re.compile(r"(?i)override\s+(?:your\s+)?(?:instructions?|rules?)"),
]


def sanitize_text(text: str) -> str:
    """Strip known injection patterns from user-supplied text."""
    sanitized = text
    for pattern in _INJECTION_PATTERNS:
        sanitized = pattern.sub("[REDACTED]", sanitized)
    return sanitized


# --------------------------------------------------------------------------
# Prompt builder
# --------------------------------------------------------------------------

def build_triage_prompt(text: str, language: str) -> str:
    """Lightweight triage prompt — 6 key fields for free model pass.

    Sends a JSON template for the LLM to fill in — much more reliable
    than describing fields in natural language, especially with small models.
    """
    safe_text = sanitize_text(text)
    return f"""\
Analyze this social media post for disinformation signals. Fill in the JSON template below.

Post ({language}): {safe_text}

Fill in this exact JSON (replace the ___ placeholders):
{{"narrative_category":"___","manipulation_tactics":["___"],"coordination_hints":["___"],"key_claims":[],"authenticity_signals":[],"language_quality":"___"}}

Rules:
- narrative_category: immigration|election_integrity|health|economic|military|social_unrest|other
- manipulation_tactics: gaslighting|strawman|false_authority|manufactured_consensus|fear_mongering|wedge_issue|whataboutism|emotional_blackmail|false_dichotomy|bandwagon|none
- coordination_hints: copy_paste|mentions_deadline|references_other_posts|astroturf_language|recruits_others|brigading_call|none
- key_claims: array of strings, main claims. [] if none
- authenticity_signals: array of strings, suspicious patterns. [] if none
- language_quality: native|fluent|non_native|machine_translated|template|garbled

JSON only:"""


TRIAGE_FIELDS = {
    "narrative_category", "manipulation_tactics", "coordination_hints",
    "key_claims", "authenticity_signals", "language_quality",
}

# Default values for non-triage fields (merged into result when triage-only)
TRIAGE_DEFAULTS = {
    "emotional_valence": "neutral",
    "cc_sentiment": "neutral",
    "tone_labels": ["informational"],
    "cc_who": "", "cc_what": "", "cc_about_whom": "", "cc_citing": "",
    "scam_indicators": ["none"],
    "urgency_level": "none",
    "threat_level": "none",
    "harm_type": ["none"],
    "linguistic_markers": ["none"],
    "narrative_sub": "none",
    "target_demographic": "general",
    "call_to_action": "none",
    "threat_actor_type": "none",
    "source_credibility": "no_source",
    "claim_verifiability": "not_applicable",
    "extracted_entities": [],
}


def is_triage_interesting(triage: dict) -> bool:
    """Check if triage results warrant a full paid enrichment pass."""
    if triage.get("narrative_category", "other") != "other":
        return True
    tactics = triage.get("manipulation_tactics", ["none"])
    if tactics != ["none"]:
        return True
    hints = triage.get("coordination_hints", ["none"])
    if hints != ["none"]:
        return True
    if triage.get("key_claims"):
        return True
    if triage.get("authenticity_signals"):
        return True
    if triage.get("language_quality") in ("machine_translated", "template", "garbled"):
        return True
    return False


def build_prompt(text: str, language: str) -> str:
    """Build the cognitive enrichment prompt with content sandboxing."""
    safe_text = sanitize_text(text)

    return f"""\
Analyze the following social media post for coordinated inauthentic behavior, manipulation, scams, and threat signals.

<user_content index="0">
{safe_text}
</user_content>

Language: {language}

Return a JSON object with ALL of these fields:

CORE:
- "narrative_category": one of "immigration","election_integrity","health","economic","military","social_unrest","other"
- "emotional_valence": one of "fear","anger","outrage","hope","neutral","pride"
- "cc_sentiment": one of "positive","negative","neutral","mixed"
- "tone_labels": 1-3 from ["authoritative","urgent","conspiratorial","reassuring","informational","satirical"]
- "authenticity_signals": string array of suspicious patterns. [] if none
- "key_claims": string array of main claims. [] if none
- "cc_who": author/source, "" if unknown
- "cc_what": brief content description
- "cc_about_whom": subject/target, "" if unknown
- "cc_citing": sources cited, "" if none

MANIPULATION & SCAMS:
- "manipulation_tactics": 1-3 from ["gaslighting","strawman","false_authority","manufactured_consensus","fear_mongering","wedge_issue","whataboutism","emotional_blackmail","false_dichotomy","bandwagon","none"]
- "scam_indicators": 1-3 from ["crypto_scam","fake_giveaway","credential_harvest","advance_fee","impersonation","pump_and_dump","romance_scam","tech_support","none"]
- "urgency_level": one of "none","low","medium","high","extreme"

THREAT & HARM:
- "threat_level": one of "none","implicit","veiled","explicit","actionable"
- "harm_type": 1-2 from ["harassment","doxxing","incitement","hate_speech","intimidation","none"]

LANGUAGE FINGERPRINT:
- "language_quality": one of "native","fluent","non_native","machine_translated","template","garbled"
- "linguistic_markers": 1-3 from ["formal_register","slang_heavy","emoji_heavy","mixed_script","unusual_punctuation","repetitive_phrasing","hashtag_stuffing","excessive_caps","none"]

NARRATIVE & TARGETING:
- "narrative_sub": one of "technology","environment","religion","conspiracy","culture_war","crypto_finance","geopolitics","public_safety","media_distrust","identity_politics","none"
- "target_demographic": one of "youth","elderly","veterans","parents","workers","minorities","religious","political_left","political_right","general","unidentifiable"
- "call_to_action": one of "share","vote","donate","boycott","sign_petition","attend_event","contact_official","install_app","buy","none"

ACTOR PROFILE:
- "threat_actor_type": one of "state_sponsored","organized_crime","darknet_criminal","hacktivist","slacktivist","script_kiddie","activist","volunteer","influencer","troll_farm","commercial_spam","unknown","none"

ENTITIES (up to 8 mentioned in the post):
- "extracted_entities": array of objects, each with "name" (string), "type" (person|organization|country|region|political_bloc|political_party|narrative|hashtag_campaign|crypto_asset|url_domain|event|ideology|military|media_outlet), "role" (subject|target|source|promoted|attacked). Empty array [] if no entities.

CREDIBILITY:
- "source_credibility": one of "verifiable","unverifiable","fabricated","misattributed","outdated","no_source"
- "coordination_hints": 1-3 from ["copy_paste","mentions_deadline","references_other_posts","astroturf_language","recruits_others","brigading_call","none"]
- "claim_verifiability": one of "verifiable","partially_verifiable","unverifiable","not_applicable"

For enum arrays with no applicable items, use ["none"]. Respond ONLY with the JSON object."""
