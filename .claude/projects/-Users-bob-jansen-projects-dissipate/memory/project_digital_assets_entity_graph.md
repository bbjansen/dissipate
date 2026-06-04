---
name: Digital assets entity extraction and linking
description: Next major feature — extract and track recurring entities (people, orgs, countries, narratives, assets) across the observation graph as first-class nodes
type: project
---

## Digital Assets / Entity Graph

The platform needs an entity extraction layer that identifies and tracks **digital assets** — recurring subjects across the influence network that aren't accounts. These become first-class nodes in the intelligence graph.

### Entity Types

**Geopolitical:**

- Countries (Russia, China, Iran, US, etc.)
- Regions (Middle East, Balkans, Southeast Asia)
- Political blocs (EU, NATO, BRICS, ASEAN, Five Eyes)
- Political parties / cartels / coalitions

**People & Organizations:**

- Politicians, officials, heads of state
- Journalists, activists, whistleblowers
- Celebrities, influencers
- Companies, NGOs, government agencies
- Military / intelligence organizations

**Narratives & Beliefs:**

- Specific claims ("election was stolen", "vaccine causes X")
- Conspiracy theories (QAnon, Great Reset, etc.)
- Ideologies, political movements
- Religious movements / extremist ideologies

**Digital Assets:**

- Crypto tokens, financial instruments being pumped/dumped
- URLs/domains being amplified as "evidence"
- Hashtag campaigns (#StopTheSteal, etc.)
- Apps, platforms, tools being promoted

**Events:**

- Elections, referendums
- Protests, civil unrest
- Military conflicts
- Natural disasters being exploited

### Data Sources (already captured)

- Tier 1 enrichment: `key_claims`, `cc_who`, `cc_about_whom`, `target_demographic`, `call_to_action`, `narrative_category`, `narrative_sub`
- Observations: `hashtags`, `urls`
- Tier 2 deep analysis: `target_analysis.primary_targets`, `threat_actor_profile.likely_origin`

### Architecture Direction

- New `entities` table with type, name, aliases, first_seen, mention_count
- New `entity_mentions` junction (observation_id → entity_id)
- NER extraction as part of cognitive enrichment or as separate worker
- Entity resolution / deduplication (fuzzy matching on names)
- Entity graph visualization in dashboard

**Why:** The user wants to track what campaigns are actually about — not just who's coordinating, but what they're targeting, promoting, or attacking. Countries, political blocs, and geopolitical entities are explicitly called out as high priority.
