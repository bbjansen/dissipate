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

        # ── Demographic Profiling (inferred from text) ──────────────
        "author_age_range": {
            "type": "string",
            "enum": ["teen", "young_adult", "adult", "middle_aged", "senior", "unknown"],
        },
        "author_gender_signals": {
            "type": "string",
            "enum": ["male", "female", "non_binary", "ambiguous", "unknown"],
        },
        "author_socioeconomic": {
            "type": "string",
            "enum": ["lower", "working", "middle", "upper_middle", "upper", "unknown"],
        },
        "author_education_level": {
            "type": "string",
            "enum": ["low", "moderate", "high", "academic", "unknown"],
        },
        "cultural_identity_signals": {
            "type": "array", "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "western", "eastern_european", "middle_eastern", "south_asian",
                    "east_asian", "african", "latin_american", "indigenous",
                    "diasporic", "multicultural", "none",
                ],
            },
        },
        "religious_signals": {
            "type": "string",
            "enum": [
                "christian", "muslim", "jewish", "hindu", "buddhist",
                "atheist_secular", "spiritual", "anti_religious", "none",
            ],
        },
        "geographic_signals": {
            "type": "string",
            "enum": [
                "north_america", "europe", "uk", "middle_east", "south_asia",
                "east_asia", "africa", "latin_america", "oceania", "unknown",
            ],
        },

        # ── Subculture & Group Indicators ────────────────────────────
        "subculture_indicators": {
            "type": "array", "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "alt_right", "far_left", "qanon", "incel", "militia",
                    "sovereign_citizen", "cult", "gang", "drug_trade",
                    "crypto_bro", "tradfi", "prepper", "gamer",
                    "religious_extremist", "eco_radical", "none",
                ],
            },
        },
        "emoji_coded_signals": {
            "type": "array", "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "drug_trade", "gang_affiliation", "crypto_signals",
                    "political_coding", "hate_symbols", "sexual_coding",
                    "recruitment", "none",
                ],
            },
        },
        "radicalization_stage": {
            "type": "string",
            "enum": [
                "none", "pre_radicalization", "self_identification",
                "indoctrination", "action", "unknown",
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

# --------------------------------------------------------------------------
# Triage — static system message (cached) + minimal user message
# --------------------------------------------------------------------------

TRIAGE_SYSTEM_MSG = """\
You are a CIB triage analyst. Classify social media posts to decide if full analysis is needed. Respond ONLY with JSON. Be precise — false positives waste resources.

Output schema (all fields required):
- narrative_category: immigration|election_integrity|health|economic|military|social_unrest|other
- manipulation_tactics[]: gaslighting|strawman|false_authority|manufactured_consensus|fear_mongering|wedge_issue|whataboutism|emotional_blackmail|false_dichotomy|bandwagon|none
- coordination_hints[]: copy_paste|mentions_deadline|references_other_posts|astroturf_language|recruits_others|brigading_call|none
- language_quality: native|fluent|non_native|machine_translated|template|garbled
- key_claims[]: specific fact-checkable assertions (empty if opinion only)
- authenticity_signals[]: specific inauthenticity patterns (empty if organic)"""


def build_triage_prompt(text: str, language: str) -> str:
    """Triage user message — only the variable content (post text)."""
    safe_text = sanitize_text(text)
    return f"lang={language}\n{safe_text}"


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
    "author_age_range": "unknown",
    "author_gender_signals": "unknown",
    "author_socioeconomic": "unknown",
    "author_education_level": "unknown",
    "cultural_identity_signals": ["none"],
    "religious_signals": "none",
    "geographic_signals": "unknown",
    "subculture_indicators": ["none"],
    "emoji_coded_signals": ["none"],
    "radicalization_stage": "none",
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


# --------------------------------------------------------------------------
# Full enrichment — static system message (cached) + minimal user message
# --------------------------------------------------------------------------

FULL_SYSTEM_MSG = """\
You are a senior CIB analyst. Perform deep analysis on flagged social media posts. Respond ONLY with JSON.

Analysis axes: narrative, manipulation, actor profiling, entities, threats, coordination signals.

Output schema — all fields required, use "none"/[]/\"\" for absent values:

Core:
- narrative_category: immigration|election_integrity|health|economic|military|social_unrest|other
- emotional_valence: fear|anger|outrage|hope|neutral|pride
- cc_sentiment: positive|negative|neutral|mixed
- tone_labels[1-3]: authoritative|urgent|conspiratorial|reassuring|informational|satirical
- authenticity_signals[0-5]: free text, specific patterns
- key_claims[0-5]: free text, fact-checkable assertions
- cc_who: who is speaking (role/identity, not username, "" if unclear)
- cc_what: core message/action ("" if unclear)
- cc_about_whom: target of discussion ("" if unclear)
- cc_citing: sources/authority cited ("" if none)

Manipulation:
- manipulation_tactics[1-3]: gaslighting|strawman|false_authority|manufactured_consensus|fear_mongering|wedge_issue|whataboutism|emotional_blackmail|false_dichotomy|bandwagon|none
- scam_indicators[1-3]: crypto_scam|fake_giveaway|credential_harvest|advance_fee|impersonation|pump_and_dump|romance_scam|tech_support|none
- urgency_level: none|low|medium|high|extreme

Threat:
- threat_level: none|implicit|veiled|explicit|actionable
- harm_type[1-2]: harassment|doxxing|incitement|hate_speech|intimidation|none

Language:
- language_quality: native|fluent|non_native|machine_translated|template|garbled
- linguistic_markers[1-3]: formal_register|slang_heavy|emoji_heavy|mixed_script|unusual_punctuation|repetitive_phrasing|hashtag_stuffing|excessive_caps|none

Narrative:
- narrative_sub: technology|environment|religion|conspiracy|culture_war|crypto_finance|geopolitics|public_safety|media_distrust|identity_politics|none
- target_demographic: youth|elderly|veterans|parents|workers|minorities|religious|political_left|political_right|general|unidentifiable
- call_to_action: share|vote|donate|boycott|sign_petition|attend_event|contact_official|install_app|buy|none

Actor:
- threat_actor_type: state_sponsored|organized_crime|darknet_criminal|hacktivist|slacktivist|script_kiddie|activist|volunteer|influencer|troll_farm|commercial_spam|unknown|none

Entities:
- extracted_entities[0-8]: {name, type: person|organization|country|region|political_bloc|political_party|narrative|hashtag_campaign|crypto_asset|url_domain|event|ideology|military|media_outlet, role: subject|target|source|promoted|attacked}

Credibility:
- source_credibility: verifiable|unverifiable|fabricated|misattributed|outdated|no_source
- coordination_hints[1-3]: copy_paste|mentions_deadline|references_other_posts|astroturf_language|recruits_others|brigading_call|none
- claim_verifiability: verifiable|partially_verifiable|unverifiable|not_applicable

Demographics (inferred from text):
- author_age_range: teen|young_adult|adult|middle_aged|senior|unknown
- author_gender_signals: male|female|non_binary|ambiguous|unknown
- author_socioeconomic: lower|working|middle|upper_middle|upper|unknown
- author_education_level: low|moderate|high|academic|unknown
- cultural_identity_signals[0-3]: western|eastern_european|middle_eastern|south_asian|east_asian|african|latin_american|indigenous|diasporic|multicultural|none
- religious_signals: christian|muslim|jewish|hindu|buddhist|atheist_secular|spiritual|anti_religious|none
- geographic_signals: north_america|europe|uk|middle_east|south_asia|east_asia|africa|latin_america|oceania|unknown

Subculture:
- subculture_indicators[0-3]: alt_right|far_left|qanon|incel|militia|sovereign_citizen|cult|gang|drug_trade|crypto_bro|tradfi|prepper|gamer|religious_extremist|eco_radical|none
- emoji_coded_signals[0-3]: drug_trade|gang_affiliation|crypto_signals|political_coding|hate_symbols|sexual_coding|recruitment|none
- radicalization_stage: none|pre_radicalization|self_identification|indoctrination|action|unknown"""


def build_prompt(text: str, language: str) -> str:
    """Full enrichment user message — only the variable content (post text)."""
    safe_text = sanitize_text(text)
    return f"lang={language}\n{safe_text}"
