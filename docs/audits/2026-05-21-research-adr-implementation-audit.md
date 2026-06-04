# Research & ADR Implementation Audit

**Date:** 2026-05-21
**Auditors:** 20 parallel review agents
**Scope:** All ADRs, research documents, and their implementation across the full codebase

---

## ADR Compliance

| ADR                           | Score | Key Gap                                                                                                       |
| ----------------------------- | ----- | ------------------------------------------------------------------------------------------------------------- |
| ADR-006 (HMAC + DP)           | 70%   | DP noise on behavioral features NOT implemented on-device. Embedding noise server-side instead of client-side |
| ADR-008 (Trust/Gamification)  | 80%   | Cross-validation bonus removed. Rank thresholds drift. Capability gating is display-only                      |
| ADR-010 (Three-Tier Consent)  | 60%   | Tier 3 cryptographic thresholding (Nebula) NOT implemented. Tier 3 sends full data — opposite of ADR          |
| ADR-017 (Guardian Governance) | 50%   | Voting/quorum works. Recusal not enforced. Variable quorum not implemented                                    |
| ADR-021 (Data Cooperative)    | 5%    | Entirely aspirational — no elections, oversight committee, or transparency reports                            |
| ADR-030 (Shield/Radar)        | 85%   | Radar controller missing 6 endpoints. Legacy network module remains                                           |

## Research Implementation

| Area                     | Score | Key Gap                                                                                |
| ------------------------ | ----- | -------------------------------------------------------------------------------------- |
| Ingestion Pipeline       | 85%   | Outbox always written. No pruning. Dedup hash deviates from spec                       |
| Campaign Detection       | 90%   | All Layer 1 signals + Leiden + CCM + R₀ + Holm-Bonferroni. 7d/30d windows missing      |
| Cognitive Enrichment     | 85%   | 52 dimensions, multi-provider failover. Dead prompt code. Per-observation fan-out cost |
| ML Ensemble              | 30%   | Stub models (random 0.5). Coordination formula broken. No training pipeline            |
| Graph Features           | 85%   | 6 edge types, CCM, info theory, ACF/PACF. CCM not wired into batch pipeline            |
| Temporal Features        | 65%   | Burst + smoothing work. No cascade analysis. Entropy computed but not persisted        |
| Steganalysis + CLIP      | 75%   | EfficientNet-B0, ViT-B/32, 4 perceptual hashes. No classical stego methods             |
| Deep Analysis            | 60%   | Account trigger works. Campaign trigger dead. Results never surfaced                   |
| Extension Local ML       | 0%    | Transformers.js and ONNX Runtime Web claimed but zero implementation                   |
| Privacy Engineering      | 90%   | GDPR cascade delete, retention, epsilon tracking. Missing: geo-fencing                 |
| Scalability/Monetization | 55%   | API tiers + STIX/TAXII built. Token economy and billing not built                      |
| Multi-Platform           | 15%   | Only X/Twitter end-to-end. API layer is platform-agnostic                              |
| Observability            | 60%   | 8 dashboards, Prometheus for infra. No alerting, no error tracking                     |
| API Design               | 70%   | RFC 7807 errors, JWT+API key auth. No OpenAPI, inconsistent pagination                 |

## Critical Findings

### 1. ML Ensemble Has No Trained Models

The XGBoost + MLP ensemble uses stub models fitted on 10 random samples at startup. Both classifiers return ~0.5 probabilities. The coordination_score formula is broken (edge_signal normalization always yields 1.0). All automation/coordination scores in the system are essentially random noise.

### 2. Tier 3 Does the Opposite of ADR-010

ADR-010 specifies Tier 3 as "Anonymous Contribution" using Nebula-style cryptographic thresholding — only aggregated signals leave the device. The implementation sends full individual observations including text_excerpt. The ADR's privacy guarantee is inverted.

### 3. DP Noise on Behavioral Features Is Not Implemented

ADR-006 requires Laplace noise on engagement metrics (likes, reposts, replies, views) applied on-device before transmission. The extension passes raw values with `dp_epsilon: 0.5` as metadata only — no actual noise is injected. The privacy guarantee is a label, not a mechanism.

### 4. Extension Local ML Is Completely Missing

ADR-010 claims Transformers.js v3 for sentence-embedding similarity and ONNX Runtime Web for bot scoring. Neither library is installed. No model files, no inference code, no Web Workers for ML. The `bot_score` field exists in the schema but is always null.

### 5. Deep Analysis Results Are Never Surfaced

The deep analysis service aggregates data, calls Claude Sonnet 4, and stores results in `campaign_analysis`. But no API endpoint, no dashboard query, and no feedback loop reads from this table. The LLM cost is spent but insights are invisible.

## Missing ADRs

| #   | Title                                | Why It Matters                                                      |
| --- | ------------------------------------ | ------------------------------------------------------------------- |
| 031 | RabbitMQ Exchange/Queue Topology     | Undocumented topology caused multiple binding bugs                  |
| 032 | Extension MV3 Architecture           | wa-sqlite, service worker lifecycle, storage choices undocumented   |
| 033 | Data Collector Strategy (Playwright) | Resource-intensive, legally sensitive, operationally fragile        |
| 034 | LLM Router and Provider Failover     | Single point of failure controlling enrichment throughput           |
| 035 | WebSocket + Push Architecture        | Two independent push channels with different reliability guarantees |
| 036 | Transactional Outbox Pattern         | Atomicity guarantee between DB writes and message publishing        |
| 037 | Dockview Dashboard Layout            | Deep architectural dependency affecting every page                  |
| 038 | pnpm Monorepo Structure              | Build caching, dependency resolution, CI design                     |
| 039 | Kubernetes Namespace Topology        | Security isolation, resource quotas, network policies               |
| 040 | RFC 9457 Error Format                | Public API contract; inconsistent across services                   |
| 041 | STIX/TAXII Enterprise Export         | Partial compliance creates integration failures                     |

## Detailed Findings by Component

### Campaign Detection (90%)

- All 5 Layer 1 signals implemented (co-timing, co-URL, text-hash, co-reply, burst)
- Leiden clustering with igraph+leidenalg, correct filter (min 3 members, density >0.4)
- CCM wired but depends on external module; silent no-op if absent
- R₀ cascade scoring implemented
- Holm-Bonferroni implemented but callers don't pass flag_pvalues
- Missing: 7d and 30d analysis windows (only 24h)

### Cognitive Enrichment (85%)

- 52 structured dimensions across 15 categories
- LLM router abstracts provider concerns; Claude Haiku triage, Sonnet/Opus full
- Content moderation framing prevents refusals
- Schema-driven validation with auto-correction
- Gap: Dead prompt definition overwritten. Per-observation 6-call fan-out cost

### Graph Features (85%)

- 6 edge types with configurable windows
- Full metrics: degree, clustering, PageRank, eigenvector, spectral
- CCM, information theory, ACF/PACF all implemented
- Identity resolution via behavioral fingerprinting
- Gap: CCM and propagation modules not called from batch pipeline

### Trust Scoring (80%)

- FLTrust cosine similarity with ReLU-clipped signals
- FLDetector 3-sigma anomaly detection on 30-day rolling history
- Temporal decay, quarantine logic
- Trust/rank properly decoupled — pipeline uses only trust score
- Gap: Cross-validation bonus removed. Freshness score never recomputed

### Privacy Engineering (90%)

- GDPR cascade delete across 6 tables with audit trail
- 12-month retention via TimescaleDB policies
- Raw payloads NULLed after 72 hours
- CI enforces dp_epsilon NOT NULL invariant
- HMAC keys correctly non-extractable
- Gap: No geo-fencing (primarily a legal concern)

### Observability (60%)

- 8 Grafana dashboards covering DB, Redis, queues, workers, LLM costs
- Prometheus scrapes 4 targets (RabbitMQ, Postgres, Redis, API)
- All Python workers use structlog
- Gap: No alerting rules. No error tracking. Python workers invisible to Prometheus. Most services lack health checks

### Multi-Platform (15%)

- Only X/Twitter has adapters, parsers, and collectors
- API ingestion and campaign detection are platform-agnostic
- 9 platforms are enum values only — no data flow
- Dashboard filter list incomplete (missing 4 platforms)
