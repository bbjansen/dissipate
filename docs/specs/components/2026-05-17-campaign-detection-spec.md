# Campaign Detection Engine — Component Specification

**Date**: 2026-05-17
**Version**: 1.0
**Status**: Draft

---

## 1. Purpose & Responsibilities

The Campaign Detection Engine is the analytical core of the Dissipate Global View. It receives pseudonymized, enriched observations from the Analysis Pipeline and is solely responsible for transforming them into structured campaign intelligence objects that analysts can review and act upon.

### Responsibilities

- **Layer 1 — Statistical detection**: Near-real-time suspicion flagging using deterministic statistical methods over sliding time windows.
- **Layer 2 — Graph analysis**: Batch community detection and network structure analysis to identify coordinated clusters.
- **Layer 2.5 — Causal disambiguation (CCM)**: Distinguishes genuine coordination from organic virality using Convergent Cross Mapping on cluster time series.
- **Layer 3 — ML classification**: Ensemble model scoring of accounts, content, media, and narratives in batch.
- **Layer 4 — Campaign consolidation**: Merging scored clusters into stable campaign objects with confidence breakdowns and narrative arcs.
- **Campaign lifecycle management**: Driving the state machine from `candidate` through to terminal states (`retracted`, `archived`), including Guardian quorum enforcement.
- **Ground truth integration**: Writing confirmed campaigns to the ground truth corpus and triggering F1-monitored retraining when performance degrades.

### Explicit Non-Responsibilities

The Campaign Detection Engine does NOT:

- Provide any user-facing UI or render campaign views (owned by the Analyst Dashboard).
- Manage WebSocket connections or push real-time alerts to extensions (owned by the WebSocket Gateway).
- Ingest raw observations or perform pseudonymization (owned by the Collection Layer and Analysis Pipeline).
- Execute GDPR deletion cascades directly (owned by the GDPR Deletion Service; the engine is a consumer of deletion events via the cascade queue).
- Manage contributor trust scores or FLTrust scoring (owned by the Trust Scoring Worker).

---

## 2. Detection Layer Architecture

### Layer 1 — Statistical Detection (Near-Real-Time)

**Purpose**: Produce per-observation suspicion flags using deterministic arithmetic and regex. No ML inference. Never LLM.

**Algorithm**: Each ingested observation is evaluated against a suite of sliding-window and hash-based checks running concurrently:

| Signal                 | Method                                                                                                 | Window / Threshold              |
| ---------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------- |
| Temporal co-action     | Count distinct `platform_author_id` values with `observed_at` within 30 s of each other (configurable) | 30 s default; 3+ authors = flag |
| Anomaly detection      | Z-score and IQR on `accounts.avg_post_interval_s`; Isolation Forest on behavioral vectors              | Z > 3 or IQR outlier            |
| Burst detection        | Time-series spike detection on TimescaleDB continuous aggregates for hashtag/URL/narrative volume      | >3σ above rolling 24 h baseline |
| Co-tweet               | Exact match on `observations.text_hash` (hash index) from multiple authors                             | 2+ distinct authors             |
| Co-link                | Same URL shared by 3+ authors within 1 h (GIN index on `observations.urls`)                            | 3+ authors, 1 h window          |
| Co-reply               | Multiple accounts replying to the same `reply_to_id` within a window                                   | 3+ accounts, 10 min window      |
| Account age clustering | Density check on `accounts.platform_created_at` — burst of new accounts in a narrow window             | 5+ accounts within 24 h         |

**Input structure**:

```typescript
interface EnrichedObservation {
  id: string; // UUID
  collector_id: string; // pseudonymized collector
  platform: Platform;
  platform_author_id: string; // HMAC-pseudonymized
  observed_at: Date;
  text_hash: string; // SHA-256 of text; raw text discarded
  urls: string[];
  hashtags: string[];
  reply_to_id: string | null;
  cascade_root_id: string | null;
  coordination_score: number | null; // from prior enrichment
  trust_weight: number; // FLTrust weight applied upstream
}
```

**Output structure**:

```typescript
interface SuspicionFlags {
  observation_id: string;
  flags: SuspicionFlag[]; // array of typed flags
  window_peers: string[]; // observation IDs in same window
  layer1_score: number; // 0.0–1.0; fraction of signals triggered
  computed_at: Date;
}

interface SuspicionFlag {
  type:
    | 'co_tweet'
    | 'co_link'
    | 'co_reply'
    | 'burst'
    | 'temporal_co_action'
    | 'account_age_cluster'
    | 'anomaly';
  confidence: number;
  peer_ids: string[];
}
```

**Latency target**: p95 < 2 s per observation. Runs in the NestJS Statistical Detection Worker consuming from `ingest.valid` queue.

> **Why `ingest.valid` and not `analysis.ready`**: Layer 1 temporal co-action detection must see ALL submissions, including re-submissions of already-seen posts. Multiple collectors submitting the same post within a short window is itself a coordination signal. The DeduplicationWorker (Analysis Pipeline) only forwards new, unique observations to `analysis.ready` — consuming from `analysis.ready` would suppress this signal. Layer 1 therefore binds to `ingest.valid` to capture every submission event.

**Worker**: `StatisticalDetectionWorker` — TypeScript, NestJS microservice consumer. Publishes flags to `detection.layer1` exchange.

---

### Layer 2 — Graph Analysis (Batch)

**Purpose**: Identify coordinated clusters by building and analyzing interaction graphs. Batch cycle every 15 minutes to 1 hour (configurable).

**Graph construction**: Edges are loaded from the `edges` table into an in-memory igraph object. Each node represents a `platform_author_id`. Edge weight encodes the strength of the coordination signal (co-action count, temporal proximity, shared URL count). Three time-windowed subgraphs are analyzed independently:

| Window | Purpose                              |
| ------ | ------------------------------------ |
| 24 h   | Real-time campaign detection         |
| 7 day  | Campaign evolution tracking          |
| 30 day | Long-running campaign identification |

**Algorithms**:

| Algorithm                          | Library                                                                                                           | Purpose                                                              |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Leiden community detection         | `leidenalg` + `igraph` (NOT NetworkX — NetworkX has no native Leiden implementation)                              | Community partitioning at higher resolution than Louvain; O(n log n) |
| Density-aware walks                | Custom Skip-gram encoder on random weighted walks biased by local density (Gopalakrishnan et al., ECML-PKDD 2025) | Campaign detection in large engagement networks                      |
| Cascade position analysis          | Measure cascade depth distribution per account (Tardelli et al., 2025)                                            | Coordinated accounts cluster near cascade root                       |
| Cross-platform identity clustering | Cosine similarity on profile embeddings (handle + bio + CLIP avatar embedding); threshold 0.92                    | Link accounts believed to be the same entity across platforms        |

**Edge semantics**:

- `co_tweet`: Two authors posted identical text within 30 s; weight = 1.0.
- `co_link`: Two authors shared the same URL within 1 h; weight = 0.7.
- `co_reply`: Two authors replied to the same target within 10 min; weight = 0.6.
- `temporal_proximity`: Two authors posted within 30 s on unrelated content; weight = 0.3.
- `cross_platform`: Same entity detected across two platforms; weight = 0.9.

**What clusters look like**: A Leiden community output is a set of `platform_author_id` values with a community assignment integer and a modularity contribution score. Communities with ≥ 3 members and intra-community edge density > 0.4 are promoted to coordination clusters for Layer 2.5/3 processing.

**Input**: Edges table export for the relevant time window.

**Output structure**:

```typescript
interface CoordinationCluster {
  cluster_id: string; // UUID, stable within batch cycle
  platform_author_ids: string[]; // pseudonymized account IDs
  platforms: Platform[];
  edge_density: number; // intra-community density 0.0–1.0
  community_modularity: number;
  window: '24h' | '7d' | '30d';
  layer2_score: number; // 0.0–1.0; structural coordination confidence
  algorithm: 'leiden' | 'density_walk' | 'cascade' | 'cross_platform';
}
```

**Latency target**: Full batch cycle p95 < 10 min for graphs up to 500 K edges. Runs in the Python ML worker (`ml` K8s namespace) which exports igraph objects from PostgreSQL, computes communities with `leidenalg`, and publishes results to `detection.layer2` exchange.

**Worker**: `GraphAnalysisWorker` — Python, consumes time-windowed edge export, publishes `CoordinationCluster[]` to RabbitMQ.

---

### Layer 2.5 — Convergent Cross Mapping (CCM)

**Purpose**: Distinguish genuine coordination (a shared controller driving posting patterns across accounts) from organic virality (independent accounts reacting to the same trending event). Correlation alone does not imply coordination; CCM (Sugihara et al., Science 2012; ACCD Framework 2026) tests for causal dependency in the posting time series.

**When applied**: Only when a cluster meets minimum data requirements:

- Cluster size ≥ 5 accounts.
- At least 48 h of posting data available for all cluster members.

Clusters that do not meet these requirements skip CCM and proceed directly to Layer 3 with a note that CCM was not run (`ccm_skipped: true`).

**Algorithm**:

1. Extract per-account posting time series (event counts in fixed-width bins, e.g. 15-min bins) for all cluster members.
2. For each account pair (X, Y), construct the shadow manifold Mₓ via time-delay embedding of X's time series.
3. Attempt to reconstruct historical states of Y from nearest neighbours in Mₓ.
4. Compute reconstruction skill (cross-map skill ρ) as a function of library length L.
5. If ρ increases with L (convergence), causal coupling from X → Y (or a shared driver) is confirmed.

**Outcome interpretation**:

| CCM result                                          | Interpretation                                          | Action                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Reconstruction skill converges (ρ increases with L) | Causal coupling confirmed — genuine coordination likely | Elevate cluster confidence; contribute +0.15 to composite score                             |
| High correlation, no convergence                    | Organic virality — accounts reacting independently      | Reduce cluster confidence; contribute −0.10 to composite score; flag as potentially organic |
| Insufficient data (< 5 accounts or < 48 h)          | Cannot test causality                                   | Skip; record `ccm_skipped: true`; pass Layer 2 score unchanged                              |

**Input**: `CoordinationCluster` + per-account time series pulled from TimescaleDB.

**Output structure**:

```typescript
interface CCMResult {
  cluster_id: string;
  ccm_skipped: boolean;
  skip_reason: 'insufficient_accounts' | 'insufficient_history' | null;
  causal_coupling_confirmed: boolean | null; // null if skipped
  cross_map_skill_rho: number | null; // peak ρ at max L
  confidence_delta: number; // +0.15, −0.10, or 0.0
  layer25_note: string;
}
```

**Latency target**: p95 < 5 min per cluster (time series extraction + manifold construction). Runs in the Python ML worker.

**Worker**: `CCMAnalysisWorker` — Python, publishes `CCMResult` to `detection.layer25` exchange.

---

### Layer 3 — ML Classification (Batch)

**Purpose**: Score accounts, content, media, and narratives using trained ensemble models. Primary models are XGBoost and LightGBM ensembles. Runs hourly for content/media/narrative; per-account-update for account scoring.

**Tasks and models**:

| Task                           | Model                                                                  | Frequency            | Worker                 |
| ------------------------------ | ---------------------------------------------------------------------- | -------------------- | ---------------------- |
| Account bot scoring            | XGBoost/LightGBM ensemble (fine-tuned MLP fallback), < 100 MB          | Per account update   | Python ML worker (CPU) |
| Content clustering             | K-means / HDBSCAN on DP-noised sentence embeddings                     | Hourly batch         | Python ML worker (CPU) |
| Media fingerprint coordination | CLIP similarity clustering + perceptual hash matching (pHash/dHash)    | Hourly batch         | Python GPU worker      |
| Narrative clustering           | Sentence embedding clustering with topic labeling                      | Daily batch          | Python ML worker (CPU) |
| LLM enrichment (extraction)    | Small fine-tuned models (7 B–13 B) for structured extraction           | Per-observation      | Python ML worker       |
| Campaign summary synthesis     | Large model (Ollama + Mistral/Llama self-hosted) — analyst-facing only | On demand, ~100×/day | Python ML worker (GPU) |

**Features used for account bot scoring**:

- Temporal: `avg_post_interval_s`, variance in posting cadence, burst frequency, account age at first observation.
- Behavioral: follower/following ratio, engagement ratio (likes/posts), reply-to-original ratio.
- Network: degree centrality in co-action graph, cascade position score from Layer 2.
- Content: DP-noised embedding similarity to known-CIB narrative clusters, text_hash collision rate.
- Cross-layer: Layer 1 flag count, Layer 2 community score, CCM confidence delta.

**Training data**: Meta Threat Reports (quarterly CIB takedown datasets), X Transparency Disclosures (state-backed operations: UAE, Cuba, Russia, Venezuela, Iran, China — IOHunter datasets), EU DisinfoLab investigations, analyst-confirmed campaigns from the live ground truth corpus.

**Model weight update trigger**: Rolling F1 evaluation against held-out ground truth slice. A drop > 5% or elapsed retraining interval triggers the Ground Truth Retraining Loop (see Section 7).

**Input**: `CCMResult` + enriched observations + account feature vectors from PostgreSQL.

**Output structure**:

```typescript
interface MLClassificationResult {
  cluster_id: string;
  account_scores: AccountScore[];
  content_cluster_id: string | null;
  narrative_cluster_ids: string[];
  media_coordination_score: number;
  layer3_composite_score: number; // 0.0–1.0
  model_version: string;
  inference_at: Date;
}

interface AccountScore {
  platform_author_id: string;
  bot_score: number; // 0.0–1.0
  score_breakdown: {
    temporal: number;
    behavioral: number;
    network: number;
    content: number;
  };
}
```

**Latency target**: Account scoring p95 < 10 s per account. Batch content/narrative clustering: p95 < 30 min per hourly cycle. Model inference timeout: 30 s per inference call (see Section 8).

**Worker**: `MLClassificationWorker` — Python, consumes from `detection.layer25` output, publishes `MLClassificationResult` to `detection.layer3` exchange.

---

### Layer 4 — Campaign Consolidation

**Purpose**: Merge scored clusters and observations into stable campaign objects. Assign initial confidence scores. Determine whether a new cluster represents a new campaign or should be merged into an existing one. Emit the final campaign object to the `campaigns` table.

**Cluster-to-campaign merge logic**:

1. Compare incoming cluster's account set against all open campaigns using Jaccard similarity on `platform_author_id` sets.
2. If Jaccard similarity > 0.4 with an existing `candidate` or `detected` campaign, the cluster is merged into that campaign (union of account sets, evidence chains appended).
3. If no existing campaign matches, a new campaign is created in state `candidate`.
4. Cluster's `layer3_composite_score` contributes to the campaign's confidence breakdown.

**Confidence scoring** (see Section 5 for full formula):

- Structural score: weighted from `layer2_score` (graph density, modularity).
- Temporal score: derived from Layer 1 burst signals, temporal co-action density.
- Content score: from `layer3_composite_score` content and narrative clustering results.
- Behavioral score: from mean account `bot_score` weighted by FLTrust `trust_weight`.
- CCM modifier: `confidence_delta` from Layer 2.5 applied additively.

**Campaign object assembly**:

- Stable UUID and URL slug.
- Narrative arc: primary narratives, top hashtags, top URLs, target entities (from LLM enrichment at Layer 3).
- Member accounts: list of pseudonymized `platform_author_id` values.
- Evidence chains: typed coordination edges with per-edge confidence.
- Temporal extent: `first_activity`, `last_activity`, `peak_activity`, `duration_hours`.
- Coordination characteristics: types present, mean_time_delta, composite coordination score.
- Confidence breakdown: per-dimension scores.
- Supersession chain: `supersedes_id`, `superseded_by_id`, `merge_source_ids` for campaign merges.
- Initial state: `candidate`.

**Worker**: `CampaignConsolidationWorker` — TypeScript (NestJS), consumes from `detection.layer3` exchange, writes to `campaigns` table via Drizzle ORM, publishes `campaign.created` or `campaign.updated` events.

---

## 3. Campaign State Machine

### States

| State          | Description                                                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `candidate`    | Machine-generated; below minimum confidence threshold or insufficient evidence for analyst queue. Visible only to system.         |
| `detected`     | Confidence threshold crossed (≥ 0.5) or Layer 1/2 signals strong enough to surface to analyst queue. Analyst handoff point.       |
| `under_review` | Analyst has opened the campaign for active review (via `POST /campaigns/:id/open`). Set automatically on analyst dashboard mount. |
| `confirmed`    | Guardian quorum has validated the campaign. Permalink generated. Added to ground truth corpus.                                    |
| `disputed`     | Counter-evidence submitted; campaign under active re-evaluation.                                                                  |
| `retracted`    | Quorum determined the campaign was a false positive. Records removed from ground truth. Permalink tombstoned.                     |
| `archived`     | Terminal state. Investigation complete. All evidence preserved in immutable event log.                                            |

### Transition Table

| From             | To             | Trigger                                                                                     | Required Actor                                         | Quorum Rule                                                                        |
| ---------------- | -------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `candidate`      | `detected`     | Confidence ≥ 0.5 OR Layer 1/2 threshold breach                                              | Automated (Campaign Consolidation Worker)              | None — automated                                                                   |
| `candidate`      | `archived`     | Confidence remains < 0.3 for > 7 days with no new signals                                   | Automated                                              | None — automated                                                                   |
| `detected`       | `under_review` | Analyst opens campaign via `POST /campaigns/:id/open` (set on analyst dashboard mount)      | Analyst                                                | None — single analyst action                                                       |
| `detected`       | `confirmed`    | Guardian panel votes to confirm; confidence < 0.9                                           | Guardian quorum (§11.6)                                | 3 independent Guardians; `weighted_vote ≥ 0.66`; panel diversity entropy > 0.4     |
| `detected`       | `confirmed`    | Guardian panel votes to confirm; confidence ≥ 0.9                                           | Guardian quorum (§11.6)                                | **5 independent Guardians**; `weighted_vote ≥ 0.66`; panel diversity entropy > 0.4 |
| `detected`       | `retracted`    | Guardian panel votes to retract (false positive)                                            | Guardian quorum (§11.6)                                | 3 independent Guardians; `weighted_vote ≥ 0.66`                                    |
| `detected`       | `disputed`     | Analyst or Guardian submits counter-evidence                                                | Analyst or Guardian                                    | None; single submission sufficient                                                 |
| `under_review`   | `confirmed`    | Guardian quorum votes to confirm while campaign is under analyst review                     | Guardian quorum (§11.6)                                | 3 independent Guardians; `weighted_vote ≥ 0.66`; panel diversity entropy > 0.4     |
| `under_review`   | `archived`     | Analyst closes campaign without action OR confidence drops below 0.3 sustained for > 7 days | Analyst (manual close) or Automated (confidence decay) | None                                                                               |
| `confirmed`      | `disputed`     | Analyst or Guardian submits counter-evidence post-confirmation                              | Analyst or Guardian                                    | None; single submission sufficient                                                 |
| `confirmed`      | `retracted`    | Guardian panel votes to retract confirmed campaign                                          | Guardian quorum (§11.6)                                | **5 independent Guardians**; `weighted_vote ≥ 0.66`; panel diversity entropy > 0.4 |
| `confirmed`      | `archived`     | Investigation closed; no further activity                                                   | Analyst                                                | None; single analyst action                                                        |
| `confirmed`      | `detected`     | FedRecover rollback invalidates model weights that produced this campaign                   | Automated (Retraining Pipeline)                        | None — automated; campaign state reset for re-evaluation                           |
| `disputed`       | `confirmed`    | Guardian panel resolves dispute in favor of confirmation                                    | Guardian quorum (§11.6)                                | 3 or 5 Guardians (confidence-dependent; same rules as `detected → confirmed`)      |
| `disputed`       | `retracted`    | Guardian panel resolves dispute as false positive                                           | Guardian quorum (§11.6)                                | 3 independent Guardians; `weighted_vote ≥ 0.66`                                    |
| `retracted`      | `archived`     | Retraction confirmed; tombstone recorded                                                    | Guardian quorum (§11.6)                                | **5 independent Guardians**                                                        |
| Any non-terminal | `archived`     | Staff arbitration closes campaign                                                           | Staff (authoritative)                                  | No quorum; staff decision is final and immutable                                   |

### Dispute Quorum Clarification

The `disputed` state involves two distinct quorum rules that must not be conflated:

- **Entering `disputed` state** — No quorum required. Any authenticated analyst or Guardian may submit counter-evidence to trigger the `confirmed → disputed` transition. The state change is automatic upon evidence submission; no vote is required.
- **Resolving from `disputed` state** — Requires 5 Guardians (the higher quorum). Upon entering `disputed`, the campaign is queued for Guardian review. From `disputed`, the campaign may transition to:
  - `confirmed` — Guardian panel (5 Guardians, `weighted_vote ≥ 0.66`) finds the counter-evidence insufficient to overturn the original confirmation.
  - `retracted` — Guardian panel (5 Guardians, `weighted_vote ≥ 0.66`) validates the counter-evidence and determines the campaign is a false positive.

This distinction ensures that dispute entry is low-friction (any legitimate counter-evidence can trigger review) while resolution maintains the full high-quorum protection against erroneous retractions.

### Guardian Quorum Rules (§11.6 Summary)

- No single Guardian can change campaign state unilaterally.
- Quorum is calculated over **independent** reviews only; Guardians who submitted observations contributing to the campaign's detection are **recused** (enforced at query time via JOIN on `collector_id`).
- Bridging-weighted consensus: `weighted_vote = Σ(vote_i × bridging_score_i) / Σ(bridging_score_i)`. Decision passes when `weighted_vote ≥ 0.66` AND panel diversity (normalized entropy across platform/region/cluster dimensions) > `diversity_threshold` (default 0.4). **Bridging score definition**: bridging score is a measure of a Guardian's cross-partisan review history, derived from the proportion of their confirmed reviews that cut across ideological cluster boundaries in the coordination network. A Guardian who consistently reviews campaigns across different political or topical communities has a higher bridging score. Implementation: computed quarterly from `guardian_votes` history using the Louvain community structure of confirmed campaigns reviewed.
- Split decisions (3/2 on a 5-panel) with diversity threshold met are escalated to the **staff arbitration queue**. Staff decisions are authoritative and append-only in the event log.

---

## 4. Campaign Data Model

### `campaigns` Table (Drizzle/PostgreSQL)

```typescript
import {
  pgTable,
  uuid,
  text,
  timestamp,
  numeric,
  integer,
  jsonb,
  pgEnum,
} from 'drizzle-orm/pg-core';

export const campaignStateEnum = pgEnum('campaign_state', [
  'candidate',
  'detected',
  'confirmed',
  'disputed',
  'retracted',
  'archived',
]);

export const coordinationTypeEnum = pgEnum('coordination_type', [
  'temporal_co_action',
  'co_tweet',
  'co_link',
  'co_reply',
  'burst',
  'account_age_cluster',
  'media_fingerprint',
  'cross_platform_identity',
  'narrative_cluster',
]);

export const campaigns = pgTable('campaigns', {
  // Identity
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(), // human-readable URL segment

  // Temporal extent
  first_seen: timestamp('first_seen', { withTimezone: true }).notNull(),
  last_seen: timestamp('last_seen', { withTimezone: true }).notNull(),
  peak_activity_at: timestamp('peak_activity_at', { withTimezone: true }),
  duration_hours: numeric('duration_hours', { precision: 10, scale: 2 }),

  // Scope
  platforms: text('platforms').array().notNull(), // Platform enum values
  coordination_types: coordinationTypeEnum('coordination_types').array().notNull(),
  member_count: integer('member_count').notNull().default(0),

  // Confidence
  confidence_score: numeric('confidence_score', { precision: 5, scale: 4 }).notNull(),
  confidence_structural: numeric('confidence_structural', { precision: 5, scale: 4 }),
  confidence_temporal: numeric('confidence_temporal', { precision: 5, scale: 4 }),
  confidence_content: numeric('confidence_content', { precision: 5, scale: 4 }),
  confidence_behavioral: numeric('confidence_behavioral', { precision: 5, scale: 4 }),
  ccm_applied: boolean('ccm_applied').notNull().default(false),
  ccm_causal_confirmed: boolean('ccm_causal_confirmed'),

  // Lifecycle
  state: campaignStateEnum('state').notNull().default('candidate'),
  state_changed_at: timestamp('state_changed_at', { withTimezone: true }).notNull(),
  analyst_id: uuid('analyst_id').references(() => users.id), // set when analyst takes action

  // Narrative
  primary_narratives: jsonb('primary_narratives').$type<string[]>().notNull().default([]),
  top_hashtags: jsonb('top_hashtags').$type<string[]>().notNull().default([]),
  top_urls: jsonb('top_urls').$type<string[]>().notNull().default([]),
  target_entities: jsonb('target_entities').$type<string[]>().notNull().default([]),
  llm_summary: text('llm_summary'), // analyst-facing; synthesized on demand

  // Evidence
  contributing_observations: jsonb('contributing_observations')
    .$type<ContributingObservation[]>()
    .notNull()
    .default([]),
  evidence_chains: jsonb('evidence_chains').$type<EvidenceChain[]>().notNull().default([]),

  // Guardian governance
  guardian_votes: jsonb('guardian_votes').$type<GuardianVote[]>().notNull().default([]),
  panel_diversity_score: numeric('panel_diversity_score', { precision: 5, scale: 4 }),
  weighted_vote_result: numeric('weighted_vote_result', { precision: 5, scale: 4 }),

  // Supersession
  supersedes_id: uuid('supersedes_id').references((): AnyPgColumn => campaigns.id),
  superseded_by_id: uuid('superseded_by_id').references((): AnyPgColumn => campaigns.id),
  merge_source_ids: jsonb('merge_source_ids').$type<string[]>().default([]),

  // Model provenance
  detection_model_version: text('detection_model_version').notNull(),
  layer1_score: numeric('layer1_score', { precision: 5, scale: 4 }),
  layer2_score: numeric('layer2_score', { precision: 5, scale: 4 }),
  layer3_score: numeric('layer3_score', { precision: 5, scale: 4 }),

  // Audit
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Supporting types (stored as JSONB)
interface ContributingObservation {
  observation_id: string;
  collector_id: string; // pseudonymized
  trust_weight: number;
  layer1_flags: string[];
}

interface EvidenceChain {
  edge_type: string; // coordination_type value
  source_account: string; // pseudonymized platform_author_id
  target_account: string;
  confidence: number;
  observed_at: string; // ISO 8601
}

interface GuardianVote {
  guardian_pseudonym: string;
  decision: 'confirmed' | 'retracted' | 'abstained' | 'escalated';
  confidence_annotation: number;
  bridging_score_at_review: number;
  recusal_status: 'active' | 'recused';
  timestamp: string; // ISO 8601
}
```

**Key indexes**:

```sql
CREATE INDEX idx_campaigns_state ON campaigns (state);
CREATE INDEX idx_campaigns_confidence ON campaigns (confidence_score DESC);
CREATE INDEX idx_campaigns_first_seen ON campaigns (first_seen DESC);
CREATE INDEX idx_campaigns_platforms ON campaigns USING GIN (platforms);
CREATE INDEX idx_campaigns_coordination_types ON campaigns USING GIN (coordination_types);
```

---

## 5. Confidence Scoring

### Per-Layer Contribution

Each detection layer produces a raw score in [0.0, 1.0]. The final composite `confidence_score` is a weighted sum of per-dimension scores, modified by the CCM result and FLTrust-weighted observation contribution.

```
confidence_score =
  (w_structural × confidence_structural)
  + (w_temporal × confidence_temporal)
  + (w_content × confidence_content)
  + (w_behavioral × confidence_behavioral)
  + ccm_delta

Default weights:
  w_structural  = 0.30   (Layer 2: graph density, modularity)
  w_temporal    = 0.25   (Layer 1: co-action density, burst signals)
  w_content     = 0.25   (Layer 3: content/narrative/media clustering)
  w_behavioral  = 0.20   (Layer 3: account bot scores)
```

### Dimension Derivations

**Structural score** (`confidence_structural`): Normalized from Layer 2 `community_modularity` and intra-community `edge_density`. Leiden communities with higher modularity and density contribute higher structural scores.

**Temporal score** (`confidence_temporal`): Derived from Layer 1 flag density — fraction of observation window covered by co-action signals divided by total window length, normalized to [0, 1].

**Content score** (`confidence_content`): Mean of Layer 3 `media_coordination_score` and narrative cluster membership density. Higher when accounts share tightly bounded content and narrative fingerprints.

**Behavioral score** (`confidence_behavioral`): FLTrust-weighted mean bot score across cluster members:

```
confidence_behavioral = Σ(bot_score_i × trust_weight_i) / Σ(trust_weight_i)
```

FLTrust-weighted averaging ensures that observations from low-trust collectors contribute less to the behavioral score, making the score resistant to poisoning.

### CCM Causal Modifier

When CCM runs (cluster ≥ 5 accounts, ≥ 48 h data), the `confidence_delta` from Layer 2.5 is added directly to the weighted sum before clamping:

- Causal coupling confirmed: `ccm_delta = +0.15`
- Correlation only (no causal coupling): `ccm_delta = −0.10`
- CCM skipped: `ccm_delta = 0.0`

**Order of operations**: the CCM delta is applied to the 4-dimensional weighted sum BEFORE clamping to [0.0, 1.0]. This is intentional — CCM confirmation provides a genuine confidence boost that can push borderline campaigns to high confidence. Clamping to [0.0, 1.0] is applied AFTER the CCM delta addition.

### State Threshold Mapping

| Confidence range                  | Automatic action                                                      |
| --------------------------------- | --------------------------------------------------------------------- |
| < 0.3 after 7 days                | Campaign auto-archived from `candidate`                               |
| ≥ 0.5                             | Campaign promoted from `candidate` → `detected` (analyst queue entry) |
| ≥ 0.9 at `detected` → `confirmed` | High-stakes transition; 5-Guardian quorum required instead of 3       |

---

## 6. Three-Lane Retrieval for Analyst Context

When an analyst opens a campaign for review, the engine surfaces related past campaigns and relevant observations using a three-lane retrieval architecture adapted from SimpleMem (§7.6–7.7 of the design spec). The three lanes run in parallel and results are merged before MMR reranking.

### Lane Definitions

| Lane                 | Index                                                                                                          | Query vector                                                | Best for                                                 | CIB weight |
| -------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------- | ---------- |
| **Dense (semantic)** | pgvector HNSW on `embeddings.embedding`, `media_fingerprints.clip_embedding`, `accounts.profile_embedding`     | DP-noised embedding of the campaign's primary narrative     | Semantic similarity, narrative matching across campaigns | 0.2        |
| **Lexical**          | pg_trgm GIN on `observations.text_excerpt`; GIN on `hashtags`, `urls` arrays                                   | Top hashtags + URLs from the campaign                       | Fuzzy text matching, hashtag/URL lookup                  | 0.3        |
| **Symbolic**         | B-tree on `platform`, `platform_author_id`, `obs_type`, `observed_at`, `cascade_root_id`, `coordination_score` | Campaign's platform set, coordination types, temporal range | Structured coordination queries, temporal window overlap | 0.5        |

The symbolic lane is weighted highest for CIB queries because structured coordination signals (platform, timing, coordination type) are more discriminative than semantic similarity alone in the adversarial context.

### HyDE (Hypothetical Document Embedding)

Before querying the dense lane, the engine generates a hypothetical past campaign description using the LLM enrichment model at Layer 3. This HyDE document is embedded and used as the query vector for the HNSW index. Because HyDE generates text that resembles the target retrieval documents (past campaign records), it bridges the semantic gap between a new cluster and its historical precedents more effectively than embedding the raw query directly.

> **Restriction — Analyst Context Retrieval only**: HyDE query augmentation MUST NOT be applied in the automated Layer 1, Layer 2, or Layer 3 detection pipelines. Research 008 explicitly warns that HyDE can hallucinate plausible but fictitious CIB patterns, leading analysts toward phantom campaigns. HyDE is therefore restricted exclusively to the Analyst Context Retrieval path — i.e., only when an analyst is actively reviewing a campaign in the analyst dashboard.
>
> **`[HYPOTHETICAL MATCH]` badge**: Any campaign context retrieved via a HyDE-augmented query MUST be labeled with a `[HYPOTHETICAL MATCH]` badge in the analyst UI. This badge indicates the result was surfaced via a synthetic query document rather than direct feature matching, and the analyst should treat it as exploratory context only.
>
> **Prohibition on automated state advancement**: HyDE retrieval results MUST NOT be used to automatically advance a campaign's state or confidence score. They are informational and exploratory for analyst use only.

### MMR Reranking

After the three lanes return ranked candidates, Maximal Marginal Relevance (Carbonell & Goldstein, SIGIR 1998) is applied to the merged result set before presenting to the analyst:

```
score(d) = λ × relevance(d) − (1 − λ) × max_sim(d, selected)
```

Default `λ = 0.7` (favor relevance over diversity). The MMR step prevents the analyst from seeing 50 near-identical copies of the same bot post or the same historical campaign template — it produces a diverse cross-section covering different time periods, platforms, and coordination types relevant to the open campaign.

### Graph Embedding Lane (Supplementary)

A fourth, supplementary lane queries the graph embedding space directly. Density-aware walk embeddings produced at Layer 2 (Skip-gram encoded walk vectors) are indexed in pgvector. When an analyst opens a campaign, the cluster's graph embedding is used to find historically similar coordination network structures — campaigns with similar graph topology even if their content differs. This lane is weighted 0.0 in the default MMR merge but is available as an analyst filter ("show campaigns with similar network structure").

---

## 7. Ground Truth Integration

### Confirmed Campaigns → Ground Truth Corpus

When a campaign transitions to `confirmed` (Guardian quorum complete), the Campaign Detection Engine emits a `campaign.confirmed` event. The Ground Truth Integration Worker consumes this event and:

1. Adds the campaign's `contributing_observations` (with labels) to the ground truth corpus table (`ground_truth_records`).
2. Updates the ground truth centroid for relevant narrative clusters (used by FLTrust cosine similarity comparisons).
3. Records the addition in the immutable event log with `model_version`, `campaign_id`, and `confirmed_at` timestamp.

### Retracted Campaigns → Record Removal

When a campaign transitions to `retracted`, the engine emits a `campaign.retracted` event. The Ground Truth Integration Worker:

1. Removes all `ground_truth_records` associated with the retracted campaign's observations.
2. Recalculates affected narrative cluster centroids.
3. Records the removal in the immutable event log with retraction reason and `retracted_at` timestamp.
4. Triggers GDPR deletion cascade evaluation: if the retraction was due to a false identification of a real person's account, the GDPR Deletion Service is notified.

### F1 Monitoring and Retraining Trigger

The Continuous Model Monitor runs a rolling F1 evaluation against a held-out slice of the ground truth corpus after every confirmed/retracted batch. The evaluation computes precision, recall, and F1 at the campaign membership level.

**Retraining is triggered automatically when**:

- F1 drops > 5% from the current deployment baseline (§12.3).
- OR a scheduled retraining interval elapses (configurable; default 30 days).

On trigger:

1. A `retraining.triggered` event is emitted to the immutable event log.
2. The retraining pipeline diagnoses the degradation cause (adversary tactic shift / platform change / organic behavioral shift / data quality / model staleness — §8.2).
3. Models are retrained on the expanded ground truth corpus.
4. New weights are validated against the held-out test set; F1 must exceed the current deployment baseline.
5. If validation passes: rolling update to ML workers via Kubernetes.
6. If validation fails: FedRecover rollback restores previous weights; campaign states that were `confirmed` purely on the basis of the failed model version are reset to `detected` for re-evaluation by Guardians.

**FedRecover Operational Details**:

- **Snapshot storage**: Model weight checkpoints stored in MinIO/S3 bucket `dissipate-ml-checkpoints` at path `weights/{model_name}/{version}/checkpoint.safetensors`.
- **Snapshot frequency**: After every successful validation epoch (when F1 ≥ baseline).
- **Rollback trigger**: F1 drops > 5% below baseline AND FLDetector quarantine rate > 15% sustained over 48 h.
- **Validation procedure**: Recover candidate weights are evaluated against a held-out ground truth set (minimum 200 confirmed campaigns); weights must achieve F1 ≥ 0.85 on the held-out set before deployment.

All retraining events (trigger, diagnose, train, validate, deploy/rollback) are written as append-only records to the immutable event log.

---

## 8. Error Handling

### Layer 2 Graph Construction Failure

**Failure mode**: The Python igraph/leidenalg worker fails to build the graph (memory exhaustion, library exception, timeout).

**Detection**: Worker publishes to `detection.layer2.error` exchange with `cluster_id`, `error_type`, and `stack_trace`. Message is routed to DLQ after 3 retry attempts (exponential backoff: 5 s, 30 s, 120 s).

**Fallback behavior**:

- The Campaign Consolidation Worker (Layer 4) detects the absence of a Layer 2 result for the pending cluster after a configurable timeout (default 15 min).
- Layer 4 proceeds using **Layer 1 result only**: the `layer2_score` field is set to `null`, `confidence_structural` is computed solely from Layer 1 flag density (using the temporal score as a proxy for structural evidence), and the campaign's `confidence_score` is reduced proportionally (structural weight re-distributed to temporal: effectively `w_structural = 0`, `w_temporal = 0.55`).
- The campaign is created in state `candidate` with a `layer2_failed: true` flag. It will NOT be auto-promoted to `detected` until a Layer 2 retry succeeds or a manual override is issued by an analyst.
- An alert is emitted to the monitoring system (`detection.layer2.failure_count` counter, Prometheus).

### CCM with Insufficient Data

**Failure mode**: A cluster is submitted to Layer 2.5 but does not meet the minimum data requirements (< 5 accounts OR < 48 h posting history).

**Handling**: This is not an error — it is an expected boundary condition. The CCMAnalysisWorker records `ccm_skipped: true` and `skip_reason` in the `CCMResult`, applies `ccm_delta = 0.0`, and passes the cluster to Layer 3 with a note in `layer25_note`. No retry. No alert. The analyst interface surfaces the `ccm_skipped` flag so reviewers know causal analysis was not run.

### CCM Worker Crash / Timeout

**Failure mode**: The CCM worker crashes or does not produce a result within the timeout (default 10 min per cluster).

**Handling**: Same as the insufficient-data path — the Campaign Consolidation Worker proceeds with `ccm_skipped: true` and `ccm_delta = 0.0`. The crash/timeout is recorded as a `detection.layer25.error` event. DLQ routing applies after 3 retries.

### Model Inference Timeout (Layer 3)

**Failure mode**: An ML model inference call (XGBoost, LightGBM, LLM enrichment) exceeds the 30 s timeout.

**Detection**: Python ML worker catches the timeout exception.

**Handling**:

1. For **account bot scoring**: the account's `bot_score` is set to the prior value (last successfully computed score) with a `score_stale: true` flag. If no prior score exists, the account is assigned the platform-mean bot score with a `score_estimated: true` flag. The account's contribution to `confidence_behavioral` is downweighted by 50%.
2. For **content/narrative clustering**: the cluster is excluded from content/narrative confidence computation for this cycle. `confidence_content` is computed from media fingerprint coordination alone. A `content_cluster_skipped: true` flag is set.
3. For **LLM synthesis** (analyst-facing summary): the summary is deferred; the campaign is surfaced in the analyst queue without a pre-generated summary. The analyst can trigger on-demand synthesis.

Persistent timeouts (> 3 consecutive failures for the same model) trigger a `model.inference.degraded` alert and escalate to the ops team via the monitoring stack.

---

## 9. Dependencies

### Upstream Dependencies

| System                                    | Data provided                                                                   | Transport                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------- |
| **Analysis Pipeline** (Enrichment Worker) | `EnrichedObservation[]` — pseudonymized, DP-noised, trust-weighted observations | RabbitMQ `analysis.ready` queue                   |
| **Trust Scoring Worker**                  | `trust_weight` per observation (via `collector.trust_score` in PostgreSQL)      | PostgreSQL read; pre-applied by Analysis Pipeline |
| **Edges Table** (PostgreSQL)              | Co-action graph edges for Layer 2 graph construction                            | Direct PostgreSQL query (time-windowed export)    |
| **TimescaleDB**                           | Per-account posting time series for CCM (Layer 2.5)                             | Direct TimescaleDB query                          |

### Downstream Dependencies

| System                              | Data consumed                                                                                         | Transport                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **Analyst Dashboard**               | `campaigns` table — campaign objects in `detected`, `confirmed`, `disputed` states for analyst review | PostgreSQL read (via NestJS API)                            |
| **WebSocket Gateway**               | `campaign.created`, `campaign.updated`, `campaign.confirmed` events for real-time analyst alerts      | RabbitMQ `alerts.trigger` exchange → `q.alert.push`         |
| **Ground Truth Integration Worker** | `campaign.confirmed`, `campaign.retracted` events                                                     | RabbitMQ `campaign.*` exchange                              |
| **GDPR Deletion Service**           | `campaign.retracted` events (when retraction triggers individual data deletion cascade)               | RabbitMQ `gdpr.deletion.cascade` queue                      |
| **Retraining Pipeline**             | F1 monitoring results → retraining trigger; receives new model weights via Kubernetes rolling update  | Internal model registry + K8s                               |
| **Immutable Event Log**             | All state transitions, Guardian votes, retraining events                                              | PostgreSQL append-only writes (via `campaign_events` table) |
| **Campaign Evidence Permalinks**    | Confirmed campaign snapshot served at `https://dissipate.io/c/{campaign_id}`                          | Read from `campaigns` table via API                         |
