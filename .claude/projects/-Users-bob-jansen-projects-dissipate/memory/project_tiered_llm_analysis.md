---
name: Tiered LLM analysis strategy
description: Use cheap/free models for initial observation enrichment, reserve better models for campaign-level deep analysis
type: project
---

Two-tier LLM analysis architecture:

**Tier 1 (per-observation, high volume):** Use the cheapest/free models via OpenRouter auto-routing for initial 25-field enrichment on every observation. Speed and cost matter more than depth.

**Tier 2 (per-campaign, low volume):** When campaign detection promotes a candidate to 'detected', run a deeper analysis pass using a stronger model (Claude/GPT-4) on the aggregated campaign data — all member observations, edge patterns, narrative clusters. This produces richer campaign-level insights: coordinated narrative summary, threat actor attribution, target analysis.

**Why:** The user explicitly wants to rotate through cheap models first and save better ones for deeper/further analysis when interest is found or for campaign/grouping analysis.

**How to apply:** When implementing campaign-level analysis, use a separate LLM provider config (e.g. CAMPAIGN_LLM_MODEL) that points to a stronger model. The cognitive worker stays on cheap/auto for volume processing.
