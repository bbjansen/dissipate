# Enrichment Schema Overhaul — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand the cognitive enrichment schema from 33 to 52 LLM-inferred fields with hierarchical narrative taxonomy, criminal activity detection, covert communication flagging, content/media signals, campaign lifecycle, expanded actor profiling, and operational security indicators.

**Architecture:** Single file change to `ENRICHMENT_JSON_SCHEMA` in `prompt.py` drives everything — the validation module (`schema.py`) and derived constant sets are table-driven from this schema. Triage fields, defaults, system messages, and the `is_triage_interesting` function are updated to match. No changes to the provider pool, factory, or worker orchestration.

**Tech Stack:** Python 3.11, JSON Schema, pytest

**Spec:** `docs/superpowers/specs/2026-05-20-enrichment-schema-overhaul-design.md`

---

## File Structure

```
services/cognitive-enrichment/src/cognitive_worker/
  prompt.py          # MODIFY — schema, triage fields, defaults, system messages, is_triage_interesting
  schema.py          # MODIFY — update entity type/role sets, narrative auto-correct
  llm/pool.py        # MODIFY — update _TRIAGE_SCHEMA builder (reads from prompt.py, auto-adapts)

services/cognitive-enrichment/tests/
  test_schema.py     # MODIFY — update test fixtures for new fields
  test_prompt.py     # MODIFY — update triage interesting tests for new logic
```

---

### Task 1: Replace ENRICHMENT_JSON_SCHEMA with expanded schema

**Files:**

- Modify: `services/cognitive-enrichment/src/cognitive_worker/prompt.py:10-301`

- [ ] **Step 1: Replace the entire ENRICHMENT_JSON_SCHEMA dict**

Replace lines 10-302 in `prompt.py` with:

```python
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
                "verifiable", "unverifiable", "fabricated",
                "misattributed", "outdated", "no_source",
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
```

- [ ] **Step 2: Commit**

```bash
git add services/cognitive-enrichment/src/cognitive_worker/prompt.py
git commit -m "feat(cognitive): expand enrichment schema to 52 fields — narrative taxonomy, criminal, covert, content, actor, opsec"
```

---

### Task 2: Update derived constants, triage fields, defaults, and system messages

**Files:**

- Modify: `services/cognitive-enrichment/src/cognitive_worker/prompt.py` (everything after the schema dict)

- [ ] **Step 1: Replace the derived constant sets**

Replace lines starting at `def _enum_set` through the `VALID_*` constants with:

```python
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
```

- [ ] **Step 2: Update TRIAGE_FIELDS**

Replace the `TRIAGE_FIELDS` set:

```python
TRIAGE_FIELDS = {
    "narrative_domain", "narrative_topic", "manipulation_tactics",
    "coordination_hints", "language_quality", "key_claims",
    "authenticity_signals", "criminal_indicators", "covert_communication",
    "content_format",
}
```

- [ ] **Step 3: Update TRIAGE_DEFAULTS**

Replace the `TRIAGE_DEFAULTS` dict with defaults for all non-triage fields:

```python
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
```

- [ ] **Step 4: Update is_triage_interesting**

Replace the function:

```python
def is_triage_interesting(triage: dict) -> bool:
    """Check if triage results warrant a full paid enrichment pass."""
    if triage.get("narrative_domain", "other") != "other":
        return True
    tactics = triage.get("manipulation_tactics", ["none"])
    if tactics != ["none"]:
        return True
    hints = triage.get("coordination_hints", ["none"])
    if hints != ["none"]:
        return True
    criminal = triage.get("criminal_indicators", ["none"])
    if criminal != ["none"]:
        return True
    covert = triage.get("covert_communication", ["none"])
    if covert != ["none"]:
        return True
    if triage.get("key_claims"):
        return True
    if triage.get("authenticity_signals"):
        return True
    if triage.get("language_quality") in ("machine_translated", "template", "garbled"):
        return True
    return False
```

- [ ] **Step 5: Update TRIAGE_SYSTEM_MSG**

Replace:

```python
TRIAGE_SYSTEM_MSG = """\
You are a CIB triage analyst. Classify social media posts to decide if full analysis is needed. Be precise — false positives waste resources.

Guidelines:
- narrative_domain + narrative_topic: classify the primary narrative domain and specific topic
- criminal_indicators: flag any signs of criminal activity (trafficking, exploitation, trade, extortion)
- covert_communication: flag steganography, coded messages, hidden signals
- content_format: identify the content type (text, image, meme, video, thread, etc.)
- key_claims: only fact-checkable assertions, empty array if opinion only
- authenticity_signals: specific inauthenticity patterns, empty if organic
- coordination_hints: only if clear evidence of coordination"""
```

- [ ] **Step 6: Update FULL_SYSTEM_MSG**

Replace:

```python
FULL_SYSTEM_MSG = """\
You are a senior CIB analyst. Perform deep analysis on flagged social media posts.

Analysis axes: narrative, manipulation, criminal activity, covert communications, content/media, actor profiling, campaign lifecycle, operational security, entities, threats, coordination signals.

Field guidance (schema is enforced automatically):
- narrative_domain + narrative_topic: hierarchical classification (domain is broad, topic is specific)
- cc_who: role/identity of speaker, not username. "" if unclear
- cc_what: core message/action. "" if unclear
- cc_about_whom: target of discussion. "" if unclear
- cc_citing: sources/authority cited. "" if none
- criminal_indicators: trafficking, exploitation, illegal trade, extortion, cult activity, etc.
- criminal_severity: none < ambient < coded < direct < imminent
- covert_communication: steganography, coded messages, hidden signals in text/media
- exploitation_vectors: HOW victims are targeted (grooming, isolation, pressure, etc.)
- content_format: what kind of content this is (text, meme, video, thread, etc.)
- media_manipulation: whether media has been altered (deepfake, out of context, AI-generated)
- actor_sophistication + actor_resources: how professional and well-funded the actor appears
- temporal_pattern: one-off post vs coordinated burst vs slow drip campaign
- opsec_level: how carefully the actor hides their identity/intent
- key_claims: only fact-checkable assertions, empty if opinion only
- authenticity_signals: specific inauthenticity patterns, empty if organic
- extracted_entities: up to 8, each with name/type/role
- Use "none" for absent enum values, empty string for absent text, empty array for absent lists"""
```

- [ ] **Step 7: Commit**

```bash
git add services/cognitive-enrichment/src/cognitive_worker/prompt.py
git commit -m "feat(cognitive): update triage fields, defaults, system messages for expanded schema"
```

---

### Task 3: Update schema.py validation

**Files:**

- Modify: `services/cognitive-enrichment/src/cognitive_worker/schema.py`

- [ ] **Step 1: Update the narrative auto-correct logic**

In `validate_enrichment()`, replace the narrative auto-correct block (currently references `narrative_category` and `narrative_sub`) with:

```python
    # Auto-correct: if narrative_topic value appears in narrative_domain slot
    from .prompt import VALID_NARRATIVE_DOMAINS, VALID_NARRATIVE_TOPICS
    domain = data.get("narrative_domain")
    if domain not in VALID_NARRATIVE_DOMAINS:
        # Try to salvage — if it looks like a topic, set domain to "other"
        if domain in VALID_NARRATIVE_TOPICS:
            data["narrative_topic"] = domain
            data["narrative_domain"] = "other"
        else:
            data["narrative_domain"] = "other"
```

- [ ] **Step 2: Commit**

```bash
git add services/cognitive-enrichment/src/cognitive_worker/schema.py
git commit -m "feat(cognitive): update schema validation for narrative_domain/narrative_topic"
```

---

### Task 4: Verify \_TRIAGE_SCHEMA in pool.py auto-adapts

**Files:**

- Verify: `services/cognitive-enrichment/src/cognitive_worker/llm/pool.py`

- [ ] **Step 1: Verify the triage schema builder**

The `_TRIAGE_SCHEMA` in `pool.py` is built dynamically from `TRIAGE_FIELDS` and `ENRICHMENT_JSON_SCHEMA`:

```python
_TRIAGE_SCHEMA: dict = {
    "type": "object",
    "additionalProperties": False,
    "required": sorted(TRIAGE_FIELDS),
    "properties": {
        k: v for k, v in ENRICHMENT_JSON_SCHEMA["properties"].items()
        if k in TRIAGE_FIELDS
    },
}
```

This automatically picks up the new triage fields (`narrative_domain`, `narrative_topic`, `criminal_indicators`, `covert_communication`, `content_format`) and drops the old ones (`narrative_category`). No code change needed — just verify it works.

Run: `cd services/cognitive-enrichment && python -c "from src.cognitive_worker.llm.pool import _TRIAGE_SCHEMA; print(sorted(_TRIAGE_SCHEMA['required']))"`

Expected output: `['authenticity_signals', 'content_format', 'coordination_hints', 'covert_communication', 'criminal_indicators', 'key_claims', 'language_quality', 'manipulation_tactics', 'narrative_domain', 'narrative_topic']`

- [ ] **Step 2: Commit (only if changes were needed)**

No commit expected — this should work automatically.

---

### Task 5: Update test fixtures

**Files:**

- Modify: `services/cognitive-enrichment/tests/test_schema.py`
- Modify: `services/cognitive-enrichment/tests/test_prompt.py`

- [ ] **Step 1: Find and update test fixtures**

Search for test files that reference old field names:

```bash
cd services/cognitive-enrichment
grep -rn "narrative_category\|narrative_sub" tests/ --include="*.py"
```

Update all test fixtures to use `narrative_domain` and `narrative_topic` instead. Also add the new required fields to any fixture dicts that build a complete enrichment result.

For each test fixture that builds a complete enrichment dict, add:

```python
    # New fields
    "narrative_domain": "health",
    "narrative_topic": "anti_vax",
    "criminal_indicators": ["none"],
    "criminal_severity": "none",
    "exploitation_vectors": ["none"],
    "covert_communication": ["none"],
    "covert_confidence": "none",
    "content_format": "text_only",
    "media_manipulation": ["none"],
    "virality_indicators": ["none"],
    "target_vulnerability": ["none"],
    "actor_sophistication": "amateur",
    "actor_motivation": ["none"],
    "actor_resources": "individual",
    "temporal_pattern": "none",
    "campaign_lifecycle": "none",
    "influence_mechanism": ["none"],
    "opsec_level": "none",
    "evasion_tactics": ["none"],
```

And remove:

```python
    "narrative_category": ...,  # removed
    "narrative_sub": ...,       # removed
```

- [ ] **Step 2: Update triage interesting tests**

For test cases that check `is_triage_interesting`, update:

- Replace `"narrative_category": "health"` with `"narrative_domain": "health"`
- Add test case for criminal_indicators triggering interesting
- Add test case for covert_communication triggering interesting

- [ ] **Step 3: Run tests**

```bash
cd services/cognitive-enrichment && python -m pytest tests/ -v
```

Fix any failures.

- [ ] **Step 4: Commit**

```bash
git add services/cognitive-enrichment/tests/
git commit -m "test(cognitive): update fixtures for expanded enrichment schema"
```

---

### Task 6: Full integration verification

- [ ] **Step 1: Verify schema is valid JSON Schema**

```bash
cd services/cognitive-enrichment && python -c "
from src.cognitive_worker.prompt import ENRICHMENT_JSON_SCHEMA
print(f'Required fields: {len(ENRICHMENT_JSON_SCHEMA[\"required\"])}')
print(f'Properties: {len(ENRICHMENT_JSON_SCHEMA[\"properties\"])}')
assert len(ENRICHMENT_JSON_SCHEMA['required']) == 52, f'Expected 52, got {len(ENRICHMENT_JSON_SCHEMA[\"required\"])}'
assert set(ENRICHMENT_JSON_SCHEMA['required']) == set(ENRICHMENT_JSON_SCHEMA['properties'].keys()), 'required/properties mismatch'
print('Schema valid')
"
```

- [ ] **Step 2: Verify triage defaults cover all non-triage fields**

```bash
cd services/cognitive-enrichment && python -c "
from src.cognitive_worker.prompt import ENRICHMENT_JSON_SCHEMA, TRIAGE_FIELDS, TRIAGE_DEFAULTS
all_fields = set(ENRICHMENT_JSON_SCHEMA['required'])
covered = TRIAGE_FIELDS | set(TRIAGE_DEFAULTS.keys())
missing = all_fields - covered
assert not missing, f'Fields not in triage or defaults: {missing}'
print(f'All {len(all_fields)} fields covered (triage={len(TRIAGE_FIELDS)}, defaults={len(TRIAGE_DEFAULTS)})')
"
```

- [ ] **Step 3: Verify validation works end-to-end**

```bash
cd services/cognitive-enrichment && python -c "
from src.cognitive_worker.schema import validate_enrichment
from src.cognitive_worker.prompt import TRIAGE_DEFAULTS

# Build a minimal valid response
data = {**TRIAGE_DEFAULTS}
data.update({
    'narrative_domain': 'health', 'narrative_topic': 'anti_vax',
    'manipulation_tactics': ['fear_mongering'], 'coordination_hints': ['none'],
    'language_quality': 'native', 'key_claims': ['Vaccines cause autism'],
    'authenticity_signals': [], 'criminal_indicators': ['none'],
    'covert_communication': ['none'], 'content_format': 'text_only',
})
result = validate_enrichment(data)
print(f'Validated {len(result)} fields')
print('End-to-end validation passed')
"
```

- [ ] **Step 4: Commit (only if fixes were needed)**

---

## Verification Checklist

- [ ] `ENRICHMENT_JSON_SCHEMA` has 52 required fields and 52 properties
- [ ] `TRIAGE_FIELDS` has 10 fields (including `narrative_domain`, `narrative_topic`, `criminal_indicators`, `covert_communication`, `content_format`)
- [ ] `TRIAGE_DEFAULTS` covers all 42 non-triage fields
- [ ] `is_triage_interesting` checks `narrative_domain`, `criminal_indicators`, `covert_communication`
- [ ] `_TRIAGE_SCHEMA` in pool.py auto-builds from new fields
- [ ] `schema.py` validation handles `narrative_domain`/`narrative_topic` auto-correct
- [ ] Old fields `narrative_category` and `narrative_sub` are fully removed
- [ ] All tests pass
- [ ] System messages reference new field names and categories
