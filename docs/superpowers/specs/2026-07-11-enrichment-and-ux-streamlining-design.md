# Enrichment & UX Streamlining — Design

**Date:** 2026-07-11
**Status:** In progress — Phase 3 (partial) + Phase 4 shipped; Phase 0 purge done, awaiting user live-scrape; Phases 1–2 pending clean data.

**Progress (2026-07-11):**

- Phase 3: nudge tuning + actionable empty states shipped (`2b600f0`). Remaining: tier-gating legibility.
- Phase 4: tier clamp + tier3-signal guard + tests shipped (`3d93869`), verified e2e.
- Phase 0: DB re-baselined (observations→0, collectors kept, 26 Extension collectors promoted trusted). Pipeline readiness confirmed (llm-router qwen3:1.7b responding). **Blocked on user live-scrape (Tier 3 mode) to generate clean data.**
- Phases 1–2: pending clean data from the scrape.
  **Origin:** Three parallel audits (pipeline data-completeness, coordination/detection signals, dashboard UX friction) surfaced ~30 opportunities. This doc sequences them into four dependency-ordered workstreams.

## Context & key reframe

Runtime audit found only **71 of 613** observations were ever LLM-enriched, and **51** have embeddings. The user has confirmed the current observation data is **invalid** — most of it was captured while the extension sync path was bugged (OBSERVATION_BATCH handler / HMAC key / wire-schema mismatches, since fixed). Therefore:

- The "88% un-enriched" figure is **not** a pipeline coverage gap. It is stale/junk data.
- Work that computes or surfaces enrichment signals must be **validated against clean data**, so a data re-baseline comes first.

## Workstreams (dependency-ordered)

### Phase 0 — Data re-baseline & pipeline validation _(gated: destructive)_

Purge the invalid observation-derived data and prove the pipeline enriches a fresh, clean batch end-to-end.

- **Purge scope (to confirm before running):** `observations` and derived rows — `entities`, entity/account/campaign edges, `cd_campaigns` + members, enrichment columns, embeddings. Collectors/API-keys retained.
- **Clean batch:** either a live scrape via the now-fixed extension, or a seeded synthetic valid batch (deterministic). **Open decision.**
- **Validation:** confirm cognitive LLM stage runs → entities/sentiment populated → embeddings written → edges + campaigns form. Capture before/after counts.
- **Reversibility:** dev data, regenerable. Confirm table list with user before truncating.

### Phase 1 — Wire dormant detection signals _(gated: changes detection behavior)_

Invoke already-built, currently-uncalled code; validate each signal on Phase-0 clean data.

- `graph-features/batch_analysis.py`: call `k_hop_reachability` (bridge/core accounts, `walk_analysis.py:115`) and `cascade_velocity` (campaign phase, `propagation.py:81`); add `pg_trgm` entity semantic edges (variant hashtags/domains).
- `campaign-detection/scoring.py`: add `network_structure_score` (from `accounts.pagerank`/`clique_score`) and `multi_account_score` (from `identity_cluster_id`) as scoring dimensions/confidence modifiers.
- Migration: persist new scores on `cd_campaigns`/`accounts`.
- LLM `detection` tier (configured, no caller) — optional stretch; assess after the statistical signals land.

### Phase 2 — Surface enrichment in UI _(gated: only meaningful post-Phase-0)_

- "Key Enrichment" block on campaign + entity detail (narratives, automation/coordination scores, network score).
- Score-interpretation tooltips (what automation/coordination/sentiment mean).
- Add the hidden bot-score / threat-assessment / narrative panels to default presets so they show without ⌘B.

### Phase 3 — UX friction quick wins _(SAFE — implemented ahead of approval)_

Additive, fully reversible dashboard changes; independent of data validity.

- **[DONE]** Nudge tuning: page-visit threshold 3→8, 7-day dismissal cooldown (was per-session), benefit-focused copy — `nudge-provider.tsx`.
- **[DONE]** Actionable empty states via new optional `emptyHint` on `PanelShell`/`DefaultEmpty`; applied to Campaigns ("monitoring continuously…") and Alerts ("You're clear…").
- **[TODO]** Tier-gating legibility: context-aware disabled tooltips (extension-gate vs JWT-gate use distinct messages) + a sidebar tier badge.

### Phase 4 — Tier hardening _(gated: security/semantics)_

- Clamp effective tier to the API key's trust level (`observation.controller.ts:40` currently trusts client `dto.tier`): unverified → max tier 2. Add a way to mark a collector trusted. Closes the client-declared-tier cost/abuse vector.

## Sequencing rationale

Phase 0 first (clean data), then 1 (compute signals) → 2 (show them) → 4 (harden ingest). Phase 3 is orthogonal and safe, so it ships first. Each phase is an independent PR validated against clean data before merge.

## Open decisions for the user

1. **Phase 0 clean batch:** live scrape vs seeded synthetic batch.
2. **Phase 0 purge scope:** confirm exact table list before truncation.
3. **Phase 4:** clamp tier now, or defer-with-ticket (no untrusted traffic in local dev yet).
