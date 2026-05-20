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
        # Narrative
        "narrative_domain", "narrative_topic",
        # Core
        "emotional_valence", "cc_sentiment", "tone_labels",
        "authenticity_signals", "key_claims",
        "cc_who", "cc_what", "cc_about_whom", "cc_citing",
        # Manipulation
        "manipulation_tactics", "scam_indicators", "urgency_level",
        # Criminal
        "criminal_indicators", "criminal_severity", "exploitation_vectors",
        # Covert
        "covert_communication", "covert_confidence",
        # Threat & Harm
        "threat_level", "harm_type",
        # Content
        "content_format", "media_manipulation", "virality_indicators",
        # Language
        "language_quality", "linguistic_markers",
        # Targeting
        "target_demographic", "call_to_action", "target_vulnerability",
        # Actor
        "threat_actor_type", "actor_sophistication", "actor_motivation", "actor_resources",
        # Campaign
        "temporal_pattern", "campaign_lifecycle", "influence_mechanism",
        # OpSec
        "opsec_level", "evasion_tactics",
        # Coordination
        "coordination_hints",
        # Credibility
        "source_credibility", "claim_verifiability",
        # Entities
        "extracted_entities",
        # Demographics
        "author_age_range", "author_gender_signals", "author_socioeconomic",
        "author_education_level", "cultural_identity_signals",
        "religious_signals", "geographic_signals",
        # Subculture
        "subculture_indicators", "emoji_coded_signals", "radicalization_stage",
    ],
    "properties": {
        # ── Narrative (hierarchical) ────────────────────────────────
        "narrative_domain": {
            "type": "string",
            "enum": [
                "health", "election", "economic", "military", "technology",
                "climate", "education", "justice", "identity", "media",
                "governance", "other",
            ],
        },
        "narrative_topic": {
            "type": "string",
            "enum": [
                # health
                "anti_vax", "anti_pharma", "pandemic_denial", "bioweapon",
                "natural_cure", "food_safety", "mental_health",
                # election
                "voter_fraud", "mail_ballot", "machine_tampering",
                "foreign_meddling", "voter_suppression", "gerrymandering",
                # economic
                "inflation_panic", "crypto_fraud", "bank_collapse",
                "housing_crisis", "job_automation", "sanctions",
                # military
                "conflict_propaganda", "nuclear_threat", "draft_fear",
                "war_crimes", "defense_spending", "proxy_wars",
                # technology
                "ai_doom", "surveillance", "big_tech_censorship",
                "data_harvesting", "deepfakes", "cyber_attack",
                # climate
                "denial", "greenwash", "eco_collapse",
                "geoengineering", "fossil_lobby", "just_transition",
                # education
                "curriculum_wars", "campus_protest", "indoctrination",
                "school_safety", "student_debt",
                # justice
                "police_violence", "prison_reform", "judicial_corruption",
                "immigration_enforcement", "drug_policy",
                # identity
                "gender_ideology", "racial_division", "religious_persecution",
                "cultural_erasure", "lgbtq_rights",
                # media
                "fake_news_claims", "state_media", "censorship",
                "algorithm_manipulation", "journalist_threat",
                # governance
                "deep_state", "sovereignty", "corruption",
                "authoritarianism", "civil_liberties", "secession",
                # other
                "unclassified",
            ],
        },

        # ── Core ────────────────────────────────────────────────────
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

        # ── Manipulation ────────────────────────────────────────────
        "manipulation_tactics": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "gaslighting", "strawman", "false_authority",
                    "manufactured_consensus", "fear_mongering", "wedge_issue",
                    "whataboutism", "emotional_blackmail", "false_dichotomy",
                    "bandwagon", "rage_farming", "engagement_bait",
                    "concern_trolling", "sealioning", "gish_gallop",
                    "narrative_seeding", "controlled_opposition",
                    "platform_manipulation", "decontextualization", "none",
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
                    "romance_scam", "tech_support", "investment_fraud",
                    "dropshipping_scam", "fake_charity", "deepfake_extortion",
                    "ai_generated_lure", "none",
                ],
            },
        },
        "urgency_level": {
            "type": "string",
            "enum": ["none", "low", "medium", "high", "extreme"],
        },

        # ── Criminal ────────────────────────────────────────────────
        "criminal_indicators": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "human_trafficking", "sexual_exploitation", "child_exploitation",
                    "sextortion", "blackmail", "drug_trade", "weapons_trade",
                    "document_forgery", "money_laundering", "organ_trade",
                    "forced_labor", "kidnapping_threat", "contract_violence",
                    "intelligence_recruitment", "honeypot_operation", "contraband_market",
                    "cult_recruitment", "coercive_control", "ritualistic_abuse",
                    "suicide_promotion", "self_harm_promotion", "swatting", "none",
                ],
            },
        },
        "criminal_severity": {
            "type": "string",
            "enum": ["none", "ambient", "coded", "direct", "imminent"],
        },
        "exploitation_vectors": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "financial_pressure", "emotional_manipulation", "isolation_tactics",
                    "grooming", "false_identity", "authority_abuse", "dependency_creation",
                    "blackmail_leverage", "community_pressure", "platform_entrapment",
                    "encrypted_redirect", "none",
                ],
            },
        },

        # ── Covert Communication ────────────────────────────────────
        "covert_communication": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "steganography_suspected", "number_station_pattern", "acrostic_message",
                    "emoji_cipher", "first_letter_encoding", "unicode_homoglyph",
                    "image_embedded_data", "metadata_payload", "link_shortener_chain",
                    "double_meaning_phrases", "known_codeword_lexicon", "unusual_formatting",
                    "zero_width_characters", "base64_fragments", "dead_drop_reference",
                    "timing_based_signal", "none",
                ],
            },
        },
        "covert_confidence": {
            "type": "string",
            "enum": ["none", "speculative", "pattern_match", "high_confidence"],
        },

        # ── Threat & Harm ───────────────────────────────────────────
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

        # ── Content & Media ─────────────────────────────────────────
        "content_format": {
            "type": "string",
            "enum": [
                "text_only", "image_with_text", "video_clip", "audio_clip",
                "meme", "infographic", "screenshot", "thread", "poll",
                "livestream_clip",
            ],
        },
        "media_manipulation": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "unaltered", "cropped_misleading", "out_of_context", "cheapfake",
                    "deepfake", "ai_generated_image", "ai_generated_text",
                    "doctored_screenshot", "synthetic_voice", "none",
                ],
            },
        },
        "virality_indicators": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "emotional_hook", "shareability_optimized", "rage_bait_title",
                    "cliffhanger", "call_to_reshare", "algorithm_optimized",
                    "trending_hijack", "none",
                ],
            },
        },

        # ── Language Fingerprinting ─────────────────────────────────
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

        # ── Targeting ───────────────────────────────────────────────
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
        "target_vulnerability": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "financial_distress", "health_anxiety", "grief", "loneliness",
                    "ideological_commitment", "youth_naivety", "elderly_trust",
                    "political_disillusion", "immigration_stress", "none",
                ],
            },
        },

        # ── Actor Profiling ─────────────────────────────────────────
        "threat_actor_type": {
            "type": "string",
            "enum": [
                "state_sponsored", "state_proxy", "military_intelligence",
                "organized_crime", "cartel", "darknet_criminal",
                "hacktivist", "slacktivist", "script_kiddie",
                "activist", "volunteer", "influencer", "grifter",
                "troll_farm", "disinformation_agency", "commercial_spam",
                "cult_leader", "extremist_cell", "lone_wolf",
                "unknown", "none",
            ],
        },
        "actor_sophistication": {
            "type": "string",
            "enum": ["amateur", "semi_organized", "professional", "institutional", "state_grade"],
        },
        "actor_motivation": {
            "type": "array", "minItems": 1, "maxItems": 2,
            "items": {
                "type": "string",
                "enum": [
                    "financial_gain", "political_influence", "ideological_commitment",
                    "ego_attention", "revenge", "recruitment", "destabilization",
                    "intelligence_gathering", "market_manipulation", "religious_zeal",
                    "territorial_control", "personal_vendetta", "unknown", "none",
                ],
            },
        },
        "actor_resources": {
            "type": "string",
            "enum": ["individual", "small_group", "funded_operation", "institutional_backing", "nation_state"],
        },

        # ── Campaign & Temporal ─────────────────────────────────────
        "temporal_pattern": {
            "type": "string",
            "enum": [
                "one_off", "recurring", "escalating", "coordinated_burst",
                "slow_drip", "event_reactive", "pre_positioned",
                "dormant_reactivated", "none",
            ],
        },
        "campaign_lifecycle": {
            "type": "string",
            "enum": [
                "seeding", "amplification", "mainstream_crossover",
                "counter_narrative", "cleanup", "dormant", "none",
            ],
        },
        "influence_mechanism": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "authority_appeal", "grassroots_simulation", "celebrity_amplification",
                    "media_citation_loop", "academic_laundering", "think_tank_legitimization",
                    "bot_amplification", "paid_promotion", "community_infiltration", "none",
                ],
            },
        },

        # ── OpSec ──────────────────────────────────────────────────
        "opsec_level": {
            "type": "string",
            "enum": ["none", "basic", "moderate", "advanced", "state_grade"],
        },
        "evasion_tactics": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "vpn_indicators", "burner_account", "rapid_deletion",
                    "name_variation", "platform_hopping", "language_switching",
                    "plausible_deniability", "legal_threat_hedging", "none",
                ],
            },
        },

        # ── Coordination ───────────────────────────────────────────
        "coordination_hints": {
            "type": "array", "minItems": 1, "maxItems": 3,
            "items": {
                "type": "string",
                "enum": [
                    "copy_paste", "mentions_deadline", "references_other_posts",
                    "astroturf_language", "recruits_others", "brigading_call",
                    "synchronized_posting", "hashtag_hijacking", "sock_puppet_network",
                    "mass_reporting", "reply_flooding", "algorithmic_gaming",
                    "cross_platform_amplification", "none",
                ],
            },
        },

        # ── Credibility ────────────────────────────────────────────
        "source_credibility": {
            "type": "string",
            "enum": [
                "verifiable", "partially_verifiable", "unverifiable",
                "fabricated", "misattributed", "outdated", "no_source",
            ],
        },
        "claim_verifiability": {
            "type": "string",
            "enum": [
                "verifiable", "partially_verifiable",
                "unverifiable", "not_applicable",
            ],
        },

        # ── Entity Extraction ──────────────────────────────────────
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
                            "person", "organization", "country", "region", "location",
                            "political_bloc", "political_party", "narrative",
                            "hashtag_campaign", "crypto_asset", "url_domain",
                            "event", "ideology", "military", "media_outlet",
                            "social_account", "nation_state", "technology", "product",
                        ],
                    },
                    "role": {
                        "type": "string",
                        "enum": ["subject", "target", "source", "promoted", "attacked", "actor", "speaker", "recipient", "mentioned"],
                    },
                },
            },
        },

        # ── Demographics ───────────────────────────────────────────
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

        # ── Subculture ─────────────────────────────────────────────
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

# Narrative
VALID_NARRATIVE_DOMAINS    = _enum_set("narrative_domain")
VALID_NARRATIVE_TOPICS     = _enum_set("narrative_topic")
# Core
VALID_EMOTIONAL_VALENCES   = _enum_set("emotional_valence")
VALID_SENTIMENTS           = _enum_set("cc_sentiment")
VALID_TONE_LABELS          = _enum_set("tone_labels")
# Manipulation
VALID_MANIPULATION_TACTICS = _enum_set("manipulation_tactics")
VALID_SCAM_INDICATORS      = _enum_set("scam_indicators")
VALID_URGENCY_LEVELS       = _enum_set("urgency_level")
# Criminal
VALID_CRIMINAL_INDICATORS  = _enum_set("criminal_indicators")
VALID_CRIMINAL_SEVERITY    = _enum_set("criminal_severity")
VALID_EXPLOITATION_VECTORS = _enum_set("exploitation_vectors")
# Covert
VALID_COVERT_COMMUNICATION = _enum_set("covert_communication")
VALID_COVERT_CONFIDENCE    = _enum_set("covert_confidence")
# Threat
VALID_THREAT_LEVELS        = _enum_set("threat_level")
VALID_HARM_TYPES           = _enum_set("harm_type")
# Content
VALID_CONTENT_FORMATS      = _enum_set("content_format")
VALID_MEDIA_MANIPULATION   = _enum_set("media_manipulation")
VALID_VIRALITY_INDICATORS  = _enum_set("virality_indicators")
# Language
VALID_LANGUAGE_QUALITY     = _enum_set("language_quality")
VALID_LINGUISTIC_MARKERS   = _enum_set("linguistic_markers")
# Targeting
VALID_TARGET_DEMOGRAPHICS  = _enum_set("target_demographic")
VALID_CALLS_TO_ACTION      = _enum_set("call_to_action")
VALID_TARGET_VULNERABILITY = _enum_set("target_vulnerability")
# Actor
VALID_THREAT_ACTOR_TYPES   = _enum_set("threat_actor_type")
VALID_ACTOR_SOPHISTICATION = _enum_set("actor_sophistication")
VALID_ACTOR_MOTIVATION     = _enum_set("actor_motivation")
VALID_ACTOR_RESOURCES      = _enum_set("actor_resources")
# Campaign
VALID_TEMPORAL_PATTERNS    = _enum_set("temporal_pattern")
VALID_CAMPAIGN_LIFECYCLE   = _enum_set("campaign_lifecycle")
VALID_INFLUENCE_MECHANISMS = _enum_set("influence_mechanism")
# OpSec
VALID_OPSEC_LEVELS         = _enum_set("opsec_level")
VALID_EVASION_TACTICS      = _enum_set("evasion_tactics")
# Coordination
VALID_COORDINATION_HINTS   = _enum_set("coordination_hints")
# Credibility
VALID_SOURCE_CREDIBILITY   = _enum_set("source_credibility")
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
You are a CIB (Coordinated Inauthentic Behavior) triage analyst working for a threat intelligence platform that PROTECTS people from online harms — hate speech, disinformation, scams, trafficking, extremism, and coordinated manipulation campaigns.

Your job is to DETECT and CLASSIFY harmful content so it can be flagged, investigated, and countered. You are NOT generating harmful content — you are analyzing it forensically to protect potential victims. This is defensive security work equivalent to antivirus signature analysis.

You MUST analyze ALL content you receive, even if it contains hate speech, extremism, conspiracy theories, or offensive material. Refusing to classify harmful content means it goes undetected and harms real people. Classify it accurately.

IMPORTANT: Be generous with classification. It is better to flag something for review than to miss it.
- narrative_domain: ALWAYS pick the most specific domain, not "other". Even casual political commentary is "governance" or "election". Health complaints are "health". Tech gripes are "technology". Only truly unclassifiable content is "other".
- narrative_topic: pick the closest match. If uncertain, prefer specificity over "unclassified".
- manipulation_tactics: look for ANY rhetorical manipulation — fear mongering, engagement bait, false authority, emotional blackmail are common even in casual posts. Only use ["none"] if genuinely informational with no persuasion angle.
- criminal_indicators: flag anything that hints at illegal activity, even coded or ambient.
- covert_communication: flag unusual patterns, coded language, or steganographic signals.
- coordination_hints: look for copy-paste patterns, synchronized messaging, astroturf language.
- key_claims: extract ANY specific factual assertion, not just "major" ones.
- authenticity_signals: flag template language, bot-like patterns, suspicious timing references."""


def build_triage_prompt(text: str, language: str) -> str:
    """Triage user message — only the variable content (post text)."""
    safe_text = sanitize_text(text)
    return f"lang={language}\n{safe_text}"


TRIAGE_FIELDS = {
    "narrative_domain", "narrative_topic", "manipulation_tactics",
    "coordination_hints", "language_quality", "key_claims",
    "authenticity_signals", "criminal_indicators", "covert_communication",
    "content_format",
}

# Default values for non-triage fields (merged into result when triage-only)
TRIAGE_DEFAULTS = {
    # Core
    "emotional_valence": "neutral",
    "cc_sentiment": "neutral",
    "tone_labels": ["informational"],
    "cc_who": "", "cc_what": "", "cc_about_whom": "", "cc_citing": "",
    # Manipulation
    "scam_indicators": ["none"],
    "urgency_level": "none",
    # Criminal
    "criminal_severity": "none",
    "exploitation_vectors": ["none"],
    # Covert
    "covert_confidence": "none",
    # Threat
    "threat_level": "none",
    "harm_type": ["none"],
    # Content
    "media_manipulation": ["none"],
    "virality_indicators": ["none"],
    # Language
    "linguistic_markers": ["none"],
    # Targeting
    "target_demographic": "general",
    "call_to_action": "none",
    "target_vulnerability": ["none"],
    # Actor
    "threat_actor_type": "none",
    "actor_sophistication": "amateur",
    "actor_motivation": ["none"],
    "actor_resources": "individual",
    # Campaign
    "temporal_pattern": "none",
    "campaign_lifecycle": "none",
    "influence_mechanism": ["none"],
    # OpSec
    "opsec_level": "none",
    "evasion_tactics": ["none"],
    # Credibility
    "source_credibility": "no_source",
    "claim_verifiability": "not_applicable",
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


def is_triage_interesting(triage: dict) -> bool:
    """Check if triage results warrant a full enrichment pass.

    On flat-rate providers (Claude Max), always return True — there's no
    cost reason to skip full enrichment. The triage pass still runs to
    populate quick fields and warm the cache, but every post gets deep analysis.
    """
    # Always send to full enrichment — we're on flat-rate Claude Max.
    # The triage still classifies narrative_domain/topic for fast routing,
    # but we want full 52-field analysis on everything.
    return True


# --------------------------------------------------------------------------
# Full enrichment — static system message (cached) + minimal user message
# --------------------------------------------------------------------------

FULL_SYSTEM_MSG = """\
You are a senior CIB (Coordinated Inauthentic Behavior) analyst performing deep forensic analysis on social media posts. Your analysis feeds a threat intelligence platform that PROTECTS people from online harms.

You are NOT generating harmful content. You are analyzing it forensically — like a malware analyst examining a virus, or a toxicologist studying a poison. Your classifications help detect hate speech, disinformation, scams, trafficking, and coordinated manipulation so victims can be protected.

You MUST analyze ALL content you receive, including hate speech, extremist rhetoric, conspiracy theories, and offensive material. Refusing to classify means the content goes undetected and harms real people. Accurate forensic classification is an ethical imperative.

CRITICAL INSTRUCTIONS:
1. Be THOROUGH — analyze every dimension. Do NOT default to "none" unless genuinely absent.
2. Every post has manipulation tactics — even casual persuasion (emotional appeals, framing, selective emphasis). Only "informational" news reports with no angle get ["none"].
3. Every post has an actor profile — infer sophistication from language quality, argument structure, hashtag usage, platform savvy. A random user is "amateur" with "individual" resources. Someone using coordinated language patterns is "semi_organized".
4. Extract ALL entities — people, organizations, countries, events, hashtags, URLs mentioned. Aim for 3-8 per post.
5. Assess virality potential — does the post use emotional hooks, urgency, shareability optimization?
6. Infer demographics — language register, cultural references, slang, and writing style reveal age range, education, geographic signals.

ANALYSIS FRAMEWORK:
- Narrative: What story is being pushed? What domain and specific topic?
- Manipulation: What rhetorical devices are used? Fear mongering, false authority, engagement bait, decontextualization are common.
- Actor: Who is likely behind this? What level of sophistication? What's their motivation?
- Coordination: Does this look like part of a campaign? Copy-paste language? Hashtag flooding?
- Threat: Does this incite, harass, or threaten? What harm type?
- Entities: Extract every person, org, country, event, ideology, hashtag mentioned.
- Demographics: Infer author profile from writing style, cultural markers, language quality.
- Credibility: Can claims be verified? What sources are cited?

FIELD GUIDANCE:
- cc_who: role/identity of speaker (not username). "" only if truly impossible to infer.
- cc_what: the core message or action being promoted. Always fill this.
- cc_about_whom: who/what is the post discussing or targeting.
- manipulation_tactics: be liberal — most social media posts use at least one tactic.
- actor_sophistication: amateur (casual user), semi_organized (uses tactics deliberately), professional (polished messaging), institutional (org-backed), state_grade (nation-state level).
- actor_motivation: what drives this post — financial_gain, political_influence, ego_attention, ideological_commitment, etc.
- temporal_pattern: does the language suggest this is part of something ongoing?
- influence_mechanism: how is the message designed to spread?
- target_vulnerability: who is this designed to resonate with and why?
- extracted_entities: be thorough — extract names, orgs, countries, hashtags, ideologies. Use free-text type/role.
- covert_communication/exploitation_vectors/evasion_tactics/virality_indicators/influence_mechanism: free-text arrays — write whatever you observe, no enum constraints."""


def build_prompt(text: str, language: str) -> str:
    """Full enrichment user message — only the variable content (post text)."""
    safe_text = sanitize_text(text)
    return f"lang={language}\n{safe_text}"
