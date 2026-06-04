# Enrichment Schema Overhaul

**Date:** 2026-05-20
**Status:** Approved
**Scope:** Expand the cognitive enrichment taxonomy across all analysis axes — narrative, manipulation, criminal, covert communications, content signals, actor profiling, and operational indicators.

---

## Problem Statement

The current enrichment schema has 33 LLM-inferred fields with narrow enum coverage:

- `narrative_category` has only 7 values — cannot distinguish AI disinfo from anti-vax from crypto fraud
- Manipulation tactics miss modern patterns (rage farming, engagement bait, concern trolling)
- No fields for criminal activity (trafficking, extortion, illegal trade)
- No steganography or covert communication detection
- No content/media analysis (deepfakes, AI-generated, meme vs text)
- No temporal or campaign lifecycle signals
- No operational security assessment
- Actor profiling is flat (single field, no motivation/sophistication/resources)

## Goals

- Hierarchical narrative taxonomy with domain + topic (~80 unique combinations)
- Comprehensive criminal/illicit activity detection with severity assessment
- Covert communication and steganography flagging
- Content format and media manipulation detection
- Campaign lifecycle and temporal pattern analysis
- Multi-dimensional actor profiling (type + sophistication + motivation + resources)
- Smarter triage (10 fields, auto-escalates criminal/covert signals)
- Non-LLM metadata fields merged post-call for network/platform signals

## Non-Goals

- Changing the two-pass triage/full architecture (stays as-is)
- Modifying the provider pool or circuit breaker logic
- Dashboard visualization changes (separate follow-up)
- Database schema migration (separate follow-up — this spec covers the LLM schema only)

---

## Hierarchical Narrative Taxonomy

Replace flat `narrative_category` (7 values) + `narrative_sub` (11 values) with two-level system.

### `narrative_domain` (12 values)

```
health, election, economic, military, technology, climate,
education, justice, identity, media, governance, other
```

### `narrative_topic` (per-domain, ~80 total)

```
health:       anti_vax, anti_pharma, pandemic_denial, bioweapon, natural_cure, food_safety, mental_health
election:     voter_fraud, mail_ballot, machine_tampering, foreign_meddling, voter_suppression, gerrymandering
economic:     inflation_panic, crypto_fraud, bank_collapse, housing_crisis, job_automation, sanctions
military:     conflict_propaganda, nuclear_threat, draft_fear, war_crimes, defense_spending, proxy_wars
technology:   ai_doom, surveillance, big_tech_censorship, data_harvesting, deepfakes, cyber_attack
climate:      denial, greenwash, eco_collapse, geoengineering, fossil_lobby, just_transition
education:    curriculum_wars, campus_protest, indoctrination, school_safety, student_debt
justice:      police_violence, prison_reform, judicial_corruption, immigration_enforcement, drug_policy
identity:     gender_ideology, racial_division, religious_persecution, cultural_erasure, lgbtq_rights
media:        fake_news_claims, state_media, censorship, algorithm_manipulation, journalist_threat
governance:   deep_state, sovereignty, corruption, authoritarianism, civil_liberties, secession
other:        unclassified
```

**Removed fields:** `narrative_category`, `narrative_sub` — replaced by the above.

---

## Manipulation & Coordination

### `manipulation_tactics` — array, max 3 (expanded from 11 to 20)

```
gaslighting, strawman, false_authority, manufactured_consensus,
fear_mongering, wedge_issue, whataboutism, emotional_blackmail,
false_dichotomy, bandwagon, rage_farming, engagement_bait,
concern_trolling, sealioning, gish_gallop, narrative_seeding,
controlled_opposition, platform_manipulation, decontextualization, none
```

### `coordination_hints` — array, max 3 (expanded from 7 to 14)

```
copy_paste, mentions_deadline, references_other_posts, astroturf_language,
recruits_others, brigading_call, synchronized_posting, hashtag_hijacking,
sock_puppet_network, mass_reporting, reply_flooding, algorithmic_gaming,
cross_platform_amplification, none
```

### `scam_indicators` — array, max 3 (expanded from 9 to 14)

```
crypto_scam, fake_giveaway, credential_harvest, advance_fee,
impersonation, pump_and_dump, romance_scam, tech_support,
investment_fraud, dropshipping_scam, fake_charity, deepfake_extortion,
ai_generated_lure, none
```

---

## Criminal Activity Detection (new)

### `criminal_indicators` — array, max 3

```
human_trafficking, sexual_exploitation, child_exploitation,
sextortion, blackmail, drug_trade, weapons_trade,
document_forgery, money_laundering, organ_trade,
forced_labor, kidnapping_threat, contract_violence,
intelligence_recruitment, honeypot_operation, contraband_market,
cult_recruitment, coercive_control, ritualistic_abuse,
suicide_promotion, self_harm_promotion, swatting, none
```

### `criminal_severity` — enum

```
none, ambient, coded, direct, imminent
```

- `ambient` — general culture/environment promoting the activity
- `coded` — using known euphemisms or symbols
- `direct` — explicit discussion of criminal activity
- `imminent` — actionable/operational, immediate threat

### `exploitation_vectors` — array, max 3

```
financial_pressure, emotional_manipulation, isolation_tactics,
grooming, false_identity, authority_abuse, dependency_creation,
blackmail_leverage, community_pressure, platform_entrapment,
encrypted_redirect, none
```

---

## Covert Communication Detection (new)

### `covert_communication` — array, max 3

```
steganography_suspected, number_station_pattern, acrostic_message,
emoji_cipher, first_letter_encoding, unicode_homoglyph,
image_embedded_data, metadata_payload, link_shortener_chain,
double_meaning_phrases, known_codeword_lexicon, unusual_formatting,
zero_width_characters, base64_fragments, dead_drop_reference,
timing_based_signal, none
```

### `covert_confidence` — enum

```
none, speculative, pattern_match, high_confidence
```

---

## Content & Media Signals (new)

### `content_format` — enum

```
text_only, image_with_text, video_clip, audio_clip, meme,
infographic, screenshot, thread, poll, livestream_clip
```

### `media_manipulation` — array, max 3

```
unaltered, cropped_misleading, out_of_context, cheapfake, deepfake,
ai_generated_image, ai_generated_text, doctored_screenshot,
synthetic_voice, none
```

### `virality_indicators` — array, max 3

```
emotional_hook, shareability_optimized, rage_bait_title, cliffhanger,
call_to_reshare, algorithm_optimized, trending_hijack, none
```

---

## Campaign & Temporal Signals (new)

### `temporal_pattern` — enum

```
one_off, recurring, escalating, coordinated_burst, slow_drip,
event_reactive, pre_positioned, dormant_reactivated, none
```

### `campaign_lifecycle` — enum

```
seeding, amplification, mainstream_crossover, counter_narrative,
cleanup, dormant, none
```

### `influence_mechanism` — array, max 3

```
authority_appeal, grassroots_simulation, celebrity_amplification,
media_citation_loop, academic_laundering, think_tank_legitimization,
bot_amplification, paid_promotion, community_infiltration, none
```

---

## Actor Profiling (expanded)

### `threat_actor_type` — enum (expanded from 13 to 21)

```
state_sponsored, state_proxy, military_intelligence,
organized_crime, cartel, darknet_criminal,
hacktivist, slacktivist, script_kiddie,
activist, volunteer, influencer, grifter,
troll_farm, disinformation_agency, commercial_spam,
cult_leader, extremist_cell, lone_wolf,
unknown, none
```

### `actor_sophistication` — enum (new)

```
amateur, semi_organized, professional, institutional, state_grade
```

### `actor_motivation` — array, max 2 (new)

```
financial_gain, political_influence, ideological_commitment,
ego_attention, revenge, recruitment, destabilization,
intelligence_gathering, market_manipulation, religious_zeal,
territorial_control, personal_vendetta, unknown, none
```

### `actor_resources` — enum (new)

```
individual, small_group, funded_operation, institutional_backing, nation_state
```

---

## Operational Security (new)

### `opsec_level` — enum

```
none, basic, moderate, advanced, state_grade
```

### `evasion_tactics` — array, max 3

```
vpn_indicators, burner_account, rapid_deletion, name_variation,
platform_hopping, language_switching, plausible_deniability,
legal_threat_hedging, none
```

---

## Targeting (expanded)

### `target_vulnerability` — array, max 3 (new)

```
financial_distress, health_anxiety, grief, loneliness,
ideological_commitment, youth_naivety, elderly_trust,
political_disillusion, immigration_stress, none
```

Existing `target_demographic` and `call_to_action` remain unchanged.

---

## Existing Fields (unchanged)

These fields remain as-is from the current schema:

- `emotional_valence`, `cc_sentiment`, `tone_labels`
- `authenticity_signals`, `key_claims`
- `cc_who`, `cc_what`, `cc_about_whom`, `cc_citing`
- `urgency_level`, `threat_level`, `harm_type`
- `language_quality`, `linguistic_markers`
- `target_demographic`, `call_to_action`
- `extracted_entities`
- `source_credibility`, `claim_verifiability`
- `author_age_range`, `author_gender_signals`, `author_socioeconomic`, `author_education_level`
- `cultural_identity_signals`, `religious_signals`, `geographic_signals`
- `subculture_indicators`, `emoji_coded_signals`, `radicalization_stage`

---

## Non-LLM Metadata Fields

Derived from platform APIs, network analysis, or heuristics. Merged into the enrichment result AFTER the LLM call, before storage. NOT part of the LLM schema.

| Field                      | Source          | Logic                                              |
| -------------------------- | --------------- | -------------------------------------------------- |
| `posting_velocity`         | Platform API    | Posts/hour in last 24h window                      |
| `account_age_days`         | Platform API    | Days since account creation                        |
| `follower_following_ratio` | Platform API    | Follower/following ratio anomaly                   |
| `burst_detected`           | Heuristic       | >N posts in M minutes                              |
| `network_cluster_id`       | Graph engine    | Which coordination cluster this account belongs to |
| `cross_platform_match`     | Entity resolver | Same actor detected on another platform            |

---

## Updated Triage

### Triage fields (10 — up from 6)

```
narrative_domain, narrative_topic, manipulation_tactics,
coordination_hints, language_quality, key_claims,
authenticity_signals, criminal_indicators, covert_communication,
content_format
```

### `is_triage_interesting` logic

Flag for full enrichment if ANY of:

- `narrative_domain` is not `other`
- `manipulation_tactics` contains anything other than `none`
- `coordination_hints` contains anything other than `none`
- `criminal_indicators` contains anything other than `none`
- `covert_communication` contains anything other than `none`
- `authenticity_signals` is non-empty
- `language_quality` is `machine_translated`, `template`, or `garbled`

Criminal content, covert communications, and coded messages automatically escalate to full enrichment.

---

## Field Count Summary

| Category             | Fields                                                                                                                                                                | Count  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Narrative            | `narrative_domain`, `narrative_topic`                                                                                                                                 | 2      |
| Core                 | `emotional_valence`, `cc_sentiment`, `tone_labels`, `authenticity_signals`, `key_claims`, `cc_who`, `cc_what`, `cc_about_whom`, `cc_citing`                           | 9      |
| Manipulation         | `manipulation_tactics`, `scam_indicators`, `urgency_level`                                                                                                            | 3      |
| Criminal             | `criminal_indicators`, `criminal_severity`, `exploitation_vectors`                                                                                                    | 3      |
| Covert               | `covert_communication`, `covert_confidence`                                                                                                                           | 2      |
| Threat               | `threat_level`, `harm_type`                                                                                                                                           | 2      |
| Content              | `content_format`, `media_manipulation`, `virality_indicators`                                                                                                         | 3      |
| Language             | `language_quality`, `linguistic_markers`                                                                                                                              | 2      |
| Targeting            | `target_demographic`, `call_to_action`, `target_vulnerability`                                                                                                        | 3      |
| Actor                | `threat_actor_type`, `actor_sophistication`, `actor_motivation`, `actor_resources`                                                                                    | 4      |
| Campaign             | `temporal_pattern`, `campaign_lifecycle`, `influence_mechanism`                                                                                                       | 3      |
| OpSec                | `opsec_level`, `evasion_tactics`                                                                                                                                      | 2      |
| Coordination         | `coordination_hints`                                                                                                                                                  | 1      |
| Credibility          | `source_credibility`, `claim_verifiability`                                                                                                                           | 2      |
| Entities             | `extracted_entities`                                                                                                                                                  | 1      |
| Demographics         | `author_age_range`, `author_gender_signals`, `author_socioeconomic`, `author_education_level`, `cultural_identity_signals`, `religious_signals`, `geographic_signals` | 7      |
| Subculture           | `subculture_indicators`, `emoji_coded_signals`, `radicalization_stage`                                                                                                | 3      |
| **Total LLM**        |                                                                                                                                                                       | **52** |
| **Non-LLM metadata** |                                                                                                                                                                       | **6**  |

**Removed fields:** `narrative_category`, `narrative_sub`

**Token impact:**

- Triage output: ~150 tokens (10 fields)
- Full output: ~600-800 tokens (52 fields)
- System prompt: ~200 tokens (analytical guidance only, schema enforced at API level)

---

## Migration Notes

- `narrative_category` values must be mapped to `narrative_domain` in existing data
- `narrative_sub` values must be mapped to `narrative_topic`
- New fields get default values (`none`, `[]`, or `unknown`) for existing records
- Dashboard filters need updating for the new taxonomy (separate spec)
- Database columns/indexes for new fields (separate migration)
