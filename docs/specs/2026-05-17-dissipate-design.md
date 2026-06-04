# Dissipate — System Design Specification

**Date**: 2026-05-17
**Version**: 1.0
**Status**: Draft — Pending Review

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Product Model](#2-product-model)
   - 2.7 [Campaign Evidence Permalinks](#27-campaign-evidence-permalinks)
3. [Technology Stack](#3-technology-stack)
4. [Collection Layer](#4-collection-layer)
5. [Local Pipeline (Tier 1)](#5-local-pipeline-tier-1)
6. [Server Pipeline (Tier 2/3)](#6-server-pipeline-tier-23)
7. [Analysis Engine](#7-analysis-engine)
8. [Cybernetic Feedback Loop](#8-cybernetic-feedback-loop)
9. [Privacy & Compliance](#9-privacy--compliance)
10. [Adversarial Defense](#10-adversarial-defense)
11. [Community & Gamification](#11-community--gamification)
12. [Evaluation Framework](#12-evaluation-framework)
13. [Scalability Roadmap](#13-scalability-roadmap)
14. [Infrastructure & Deployment](#14-infrastructure--deployment)
15. [API Design (NestJS)](#15-api-design-nestjs)
16. [Licensing & Open Source](#16-licensing--open-source)
17. [Future Capabilities](#17-future-capabilities)

- 17.7 [Mobile Coverage (Known Limitation)](#177-mobile-coverage-known-limitation)

18. [Research References](#18-research-references)

---

## 1. Executive Summary

Dissipate is an open-source, privacy-preserving platform for detecting Coordinated Inauthentic Behavior (CIB) across social media. It fills the gap left by the dismantling of the Stanford Internet Observatory (2024), the shutdown of CrowdTangle (August 2024), and the effective collapse of Botometer after Twitter API restrictions (2023). No actively maintained tool combines crowdsourced data collection, ML-based coordination detection, cross-platform correlation, adaptive models, and GDPR-compliant privacy design (per research 001).

Dissipate operates a dual-product model. The **Personal View** (consumer product) provides individual users with local bot scoring and feed analysis via a browser extension that works entirely offline. The **Global View** (institutional product) aggregates pseudonymized observations from opt-in contributors to detect campaigns at scale, serving researchers, journalists, and trust-and-safety teams. Every consumer user who opts in becomes a sensor in the global intelligence network, creating a data flywheel where the consumer product drives the institutional product's value.

---

## 2. Product Model

### 2.1 Three-Tier Operating Model

Dissipate uses a tiered consent architecture validated by academic research on dynamic consent systems (per research 010, Khalid et al. 2023). Users select their tier at install and can change it at any time.

| Tier | Name                       | What happens                                                                                                                                        | Data leaves device    | Account required |
| ---- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ---------------- |
| 1    | **Local-Only**             | Extension collects, processes, and displays analysis entirely on-device. Zero network traffic to Dissipate servers.                                 | No                    | No               |
| 2    | **Server Sync**            | Pseudonymized observations sync to central server. User receives global intelligence (campaign alerts, updated scores, model weights).              | Yes (pseudonymized)   | Yes (free)       |
| 3    | **Anonymous Contribution** | Only aggregated signals leave the device, using Nebula-style cryptographic thresholding (per research 010). No individual observations transmitted. | Yes (aggregated only) | Yes (free)       |

> **Tier 3 account note**: "Anonymous" refers to the contribution payload (aggregated signals only; no individual observations), not to the network session. A free account is still required for rate-limiting enforcement, score pushback routing, and abuse prevention. The account is not linked to individual contributions at the data layer.

### 2.2 Dual Product

| Product           | Target                                               | Revenue role                                                                                 |
| ----------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Personal View** | Individual users, journalists, researchers           | Consumer growth engine. Free tier drives adoption and data collection.                       |
| **Global View**   | NGOs, newsrooms, trust-and-safety teams, governments | Institutional monetization. Aggregate campaign intelligence, API access, analyst dashboards. |

### 2.3 Data Flywheel

```
Users install extension (zero friction, Tier 1)
    |
    v
Local value demonstrated (bot scores, feed analysis)
    |
    v
User opts into Tier 2/3 (global intelligence access)
    |
    v
Pseudonymized observations flow to server
    |
    v
More data -> better models -> better local scores
    |
    v
Better scores -> more installs -> more data
```

### 2.4 Monetization Tiers

Modeled after the VirusTotal API key pattern (per research 011): the browser extension uses the same API key issued at account creation.

| Tier           | Price      | API calls/day | Rate limit | Features                                                                                                                              |
| -------------- | ---------- | ------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Free**       | $0         | 1,000         | 1 req/sec  | Basic bot scores, 30-day history, public dashboard                                                                                    |
| **Pro**        | $49/month  | 50,000        | 10 req/sec | Advanced analytics, 1-year history, WebSocket real-time channel                                                                       |
| **Analyst**    | $199/month | 500,000       | 50 req/sec | Global dashboard, campaign explorer, graph/timeline APIs, export, dispute campaigns (submit counter-evidence for confirmed campaigns) |
| **Enterprise** | Custom     | Unlimited     | Dedicated  | SLA, STIX/TAXII feeds, on-premise option, analyst support                                                                             |

### 2.5 License Key Model

```
Extension install (Tier 1, no key)
    -> All processing local, no API calls

Account creation (Tier 2/3, free API key issued)
    -> Key stored in extension settings
    -> All API calls authenticated via X-API-Key header
    -> Rate limits enforced per key at API gateway

Upgrade (Pro/Analyst/Enterprise license key)
    -> Same key, higher quotas and feature flags
    -> Key tier resolved on every request via ApiKeyGuard
```

### 2.6 Conversion Funnel

Free-to-paid conversion target: 2-5% (industry benchmark for data platforms, per research 011). Primary revenue from Enterprise tier, not individual subscriptions. Enterprise buyers purchase aggregate campaign intelligence (per research 011, Section 5).

### 2.7 Campaign Evidence Permalinks

Pro and Analyst tier users can generate a signed, stable permalink for any analyst-confirmed campaign:

```
https://dissipate.io/c/{campaign_id}
```

#### What the permalink resolves to

The permalink serves a read-only campaign snapshot containing:

| Field                      | Notes                                                                           |
| -------------------------- | ------------------------------------------------------------------------------- |
| **Confidence score**       | Numeric score at time of confirmation                                           |
| **Narrative summary**      | LLM-generated summary (no raw post content)                                     |
| **Evidence chain summary** | Aggregated signal types and counts (e.g. "47 co-link events, 12 burst windows") |
| **Timeline**               | First observed / last observed / confirmed timestamps                           |
| **Member account count**   | Integer count only — no pseudonymized identifiers or individual account data    |
| **Confirming analyst**     | Display name of the analyst who confirmed the campaign                          |

Raw observation content, pseudonymized account identifiers, and individual account data are never exposed via the permalink. The permalink surfaces aggregate campaign intelligence only.

#### Cryptographic signing

Each snapshot is signed with HMAC-SHA256 using a server-managed key and includes a `signed_at` timestamp in ISO 8601 format. Downstream readers can request the current HMAC verification endpoint to confirm the snapshot has not been modified since signing:

```
GET https://dissipate.io/c/{campaign_id}/verify
-> { valid: true, signed_at: "2026-05-17T09:12:34Z", algorithm: "HMAC-SHA256" }
```

#### Stability and tombstoning

The permalink is stable for the campaign's lifetime. If a campaign is retracted or superseded:

- The URL returns an HTTP 200 with a **tombstone response** (not 404 or 410) so that existing citations do not silently break
- The tombstone includes: the reason for retraction, the date of retraction, and a link to the superseding campaign (if applicable)

#### Citation format

Analysts citing Dissipate campaign intelligence in reports or journalism should use:

> Dissipate Campaign Intelligence Report, {campaign_id}, confirmed {date}, available at {permalink}

Example:

> Dissipate Campaign Intelligence Report, c/abc123, confirmed 2026-05-17, available at https://dissipate.io/c/abc123

---

## 3. Technology Stack

| Layer                         | Technology                                                    | Rationale                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Extension runtime**         | TypeScript, browser APIs                                      | Type safety, ecosystem maturity                                                                                                                            |
| **Extension local storage**   | SQLite WASM + OPFS (via wa-sqlite)                            | Production-ready per Notion migration (per research 010); SQL queries in Web Worker                                                                        |
| **Extension ML**              | Transformers.js (ONNX Runtime Web)                            | Sub-second sentence embeddings (~30MB quantized), bot scoring via ONNX (per research 010)                                                                  |
| **Extension local graph**     | graphology (JS)                                               | Lightweight in-memory graph analysis                                                                                                                       |
| **Dashboard frontend**        | TypeScript, React                                             | Component ecosystem, developer availability                                                                                                                |
| **Server / API**              | TypeScript, NestJS                                            | Module system, guards, interceptors, microservice transport, DI container                                                                                  |
| **Message queue**             | RabbitMQ via @nestjs/microservices                            | Topic routing, DLQ, quorum queues; NestJS native transport (per research 011)                                                                              |
| **Primary database**          | PostgreSQL + pgvector + TimescaleDB + pg_trgm                 | Unified relational + vector + time-series + trigram search (per research 009)                                                                              |
| **Cache**                     | Redis                                                         | Score cache, session tracking, socket.io multi-pod adapter                                                                                                 |
| **ML pipeline**               | Python (PyTorch, scikit-learn, NetworkX)                      | Model training, graph algorithms, CLIP inference, steganalysis                                                                                             |
| **HTTP transport**            | @nestjs/platform-fastify                                      | 2-3x throughput over Express; Fastify compiles JSON Schema validation at startup                                                                           |
| **ORM**                       | drizzle-orm + drizzle-kit                                     | Fastest Node.js ORM; native pgvector `vector()` column type; compiles to raw SQL with zero runtime overhead                                                |
| **RabbitMQ client**           | amqplib + RabbitmqService                                     | Custom NestJS service wrapping amqplib; exchange/queue assertion, publisher channel, per-worker consumer channels with prefetch, nack-with-requeue control |
| **WebSocket scale**           | @socket.io/redis-adapter                                      | Multi-pod WebSocket room fan-out; Redis is adapter only — RabbitMQ carries the upstream signal                                                             |
| **LLM — server (dev)**        | Anthropic Claude API                                          | Used in development and early production; cloud-managed                                                                                                    |
| **LLM — server (production)** | Ollama + Mistral/Llama (self-hosted, GPU)                     | Self-hosted in K8s; observations never leave infrastructure                                                                                                |
| **LLM — extension (BYO)**     | Provider abstraction (Anthropic / OpenAI-compatible / Ollama) | User's own key; extension calls provider directly                                                                                                          |
| **Containers**                | Docker, Kubernetes                                            | Namespace isolation, HPA scaling                                                                                                                           |
| **IaC**                       | Terraform                                                     | Cloud-agnostic infrastructure provisioning                                                                                                                 |
| **Observability**             | Prometheus, Grafana, OpenTelemetry                            | Metrics, dashboards, distributed tracing                                                                                                                   |
| **CI/CD**                     | GitHub Actions                                                | Automated pipeline with privacy invariant tests                                                                                                            |

### Required PostgreSQL Extensions

```sql
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gin;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
```

---

## 4. Collection Layer

### 4.1 Platform Adapter Interface

Every supported platform implements a common TypeScript adapter contract. Adapters are responsible for DOM observation, field extraction, and mapping into the unified observation schema (per research 009).

```typescript
interface PlatformAdapter {
  readonly platform: PlatformType;

  /** Returns a MutationObserver config for this platform's feed container */
  getFeedObserverConfig(): MutationObserverInit;

  /** Extracts a structured observation from a DOM element */
  extractObservation(element: Element): RawObservation | null;

  /** Returns CSS selectors for feed items (server-updatable) */
  getSelectors(): SelectorConfig;

  /** Validates that selectors still match the current page structure */
  validateSelectors(): SelectorValidationResult;
}
```

### 4.2 Browser Extension Architecture

```
Tab (content script)
    |
    v
DOM MutationObserver --> Platform Adapter --> RawObservation
    |
    v
Message port to background service worker
    |
    v
Processing Pipeline (Web Worker):
    1. Pseudonymize (keyed HMAC on identifiers)
    2. Add local DP noise to behavioral features
    3. Compute perceptual hash (pHash/dHash via Canvas API)
    4. Generate text embedding (Transformers.js, ~100ms)
    5. Run bot scoring model (ONNX, <50ms)
    6. Extract cognitive tuple (WHO/WHAT/WHOM/CITING/SENTIMENT)
    7. Basic coordination checks (co-timing, co-URL)
    8. Stego triage (statistical anomaly flags on media)
    9. Write to local SQLite (OPFS)
    |
    v
If Tier 2/3: delta sync to server (batched, configurable interval)
```

### 4.3 Data Collected Per Feed Item

| Field                                                         | Description                                                                   | Privacy treatment                          |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------ |
| `platform_post_id`                                            | Platform's unique post identifier                                             | HMAC-pseudonymized                         |
| `platform_author_id`                                          | Platform's unique user identifier                                             | HMAC-pseudonymized                         |
| `observed_at`                                                 | Post publication timestamp                                                    | Stored as-is (public)                      |
| `obs_type`                                                    | post, reply, repost, quote, comment, media, thread, poll                      | Stored as-is                               |
| `text_hash`                                                   | SHA-256 of original text                                                      | Hash only; text discarded after processing |
| `text_length`                                                 | Character count                                                               | Stored as-is                               |
| `text_excerpt`                                                | First 280 chars, DP-noised if configured                                      | DP-noised or null                          |
| `language`                                                    | BCP-47 language code                                                          | Stored as-is                               |
| `cc_who`                                                      | Cognitive tuple: author (pseudonymized)                                       | HMAC-pseudonymized                         |
| `cc_what`                                                     | Cognitive tuple: subject/action described in the post                         | Extracted locally                          |
| `cc_whom`                                                     | Cognitive tuple: target entity (same as `cc_about_whom` in LLM output schema) | HMAC-pseudonymized                         |
| `cc_citing`                                                   | Cognitive tuple: cited URL/hashtag/content                                    | Stored as-is (public)                      |
| `cc_sentiment`                                                | Cognitive tuple: sentiment label                                              | Extracted locally                          |
| `cascade_depth`                                               | Position in retweet/reply cascade (0 = original)                              | Stored as-is                               |
| `cascade_root_id`                                             | ID of the root post in cascade                                                | Internal reference                         |
| `likes`, `reposts`, `replies`, `quotes`, `views`, `bookmarks` | Engagement snapshot at collection time                                        | Stored as-is (public)                      |
| `hashtags`                                                    | Array of hashtags                                                             | Stored as-is (public)                      |
| `urls`                                                        | Array of URLs                                                                 | HMAC-pseudonymized if configured           |
| `media_count`, `has_url`, `has_media`                         | Media presence flags                                                          | Stored as-is                               |
| `phash`, `dhash`                                              | Perceptual hashes of attached media                                           | Hash only; media not stored                |
| `stego_flag`, `stego_score`                                   | Steganography triage result (per research 007)                                | Stored as-is                               |
| `account_creation_date`                                       | When the author's account was created (if available)                          | Stored as-is (public)                      |
| `followers`, `following`                                      | Author's follower/following counts                                            | Stored as-is (public)                      |
| `posting_regularity`                                          | Entropy of inter-post intervals                                               | Computed locally                           |
| `collector_overlap`                                           | Number of other collectors who submitted same item                            | Computed server-side                       |
| Audio fingerprint                                             | Chromaprint-style fingerprint for video/audio posts                           | Fingerprint only                           |

### 4.4 Data NOT Collected

- **Raw text** is NOT stored persistently. Text is processed in-flight (embedding, hashing, cognitive tuple extraction), then discarded (per research 003).
- **Images and video** are NOT stored. Only perceptual hashes and CLIP embeddings are retained.
- **Direct messages** are NOT collected. Only publicly visible feed items.
- **Browsing history** outside of supported platform feeds is NOT accessed.
- **HMAC keys** are NOT transmitted to the server. Keys are generated and held locally; only pseudonymized outputs leave the device.

### 4.5 Self-Healing Selector Resilience

Platform DOM structures change without notice. Dissipate uses server-pushed selector configurations to adapt:

1. Extension ships with default selectors per platform.
2. On each sync cycle (Tier 2/3), extension reports `SelectorValidationResult` to server.
3. If >10% of validation checks fail across collectors, the server flags a selector breakage.
4. Updated `SelectorConfig` is pushed to all extensions via the sync response.
5. Critical breakages trigger a manual review queue; updated selectors are tested against a browser automation harness before deployment.

### 4.6 Standalone Agent (Future Phase)

A desktop agent (Electron or Tauri) for power users who want headless collection without a browser. Runs the same adapter pipeline. Deferred to post-MVP; the extension covers the primary use case.

---

## 5. Local Pipeline (Tier 1)

### 5.1 SQLite WASM + OPFS Architecture

The local database runs in a dedicated Web Worker to avoid blocking the main thread (per research 010, validated by Notion's migration). The schema is a subset of the server schema (per research 009), optimized for single-user analytical queries.

```
Main thread (extension popup / sidebar UI)
    |  postMessage()
    v
SQLite Worker (Web Worker)
    |  wa-sqlite + OPFSCoopSyncVFS
    v
OPFS (Origin Private File System)
    |  Persistent, sandboxed, performant
    v
Local SQLite database (~500MB practical limit)
```

### 5.2 Local Processing Pipeline

All processing occurs on-device. No network calls for Tier 1.

```
RawObservation (from content script)
    |
    1. Pseudonymize: HMAC(platform_user_id, local_key) -> pseudonym
    |
    2. DP noise: add calibrated Laplace noise to behavioral features
    |      (posting frequency, engagement ratios, timing intervals)
    |
    3. Perceptual hash: pHash + dHash via Canvas API (<10ms)
    |
    4. Text embedding: mxbai-embed-xsmall-v1 via Transformers.js (~100ms, ~30MB)
    |      -> DP noise applied to embedding before local storage
    |
    5. Bot scoring: small MLP classifier via ONNX Runtime Web (<50ms, <5MB)
    |      Features: posting regularity, follower ratio, account age,
    |      engagement patterns, profile completeness
    |
    6. Cognitive tuple extraction (Phase 1 — preliminary, extension-side):
    |      Lightweight regex + heuristic extraction of WHO/WHAT/WHOM/CITING/SENTIMENT
    |      from visible DOM text (no LLM). Results are preliminary hints passed through
    |      as cc_who/cc_whom/cc_citing/cc_sentiment fields. These are REPLACED by
    |      authoritative values from Phase 2 (CognitiveWorker, server-side LLM).
    |      Note: Cognitive tuple extraction is a two-phase process:
    |        (1) lightweight heuristic extraction at the extension (Phase 1, preliminary),
    |        (2) LLM-based refinement in CognitiveWorker downstream (Phase 2, authoritative).
    |      The authoritative values are always CognitiveWorker's output.
    |
    7. Basic coordination checks:
    |      - Co-timing: posts by different authors within 30s window
    |      - Co-URL: same URL shared by 3+ authors within 1h
    |      - Text-hash match: identical text from different authors
    |
    8. Local graph: graphology in-memory graph of account->observation edges
    |      - Typed edges (per research 008, delta dump item 7)
    |      - Basic community detection (connected components)
    |
    9. Write to local SQLite
```

### 5.3 Local Dashboard Capabilities

| Feature                    | Available locally | Limitation                                                      |
| -------------------------- | ----------------- | --------------------------------------------------------------- |
| Bot score per account      | Yes               | Based on local observations only; no cross-collector validation |
| Feed health summary        | Yes               | Limited to user's own feed                                      |
| Basic coordination alerts  | Yes               | Only co-timing and co-URL within user's feed                    |
| Account timeline           | Yes               | Only locally observed activity                                  |
| Hashtag/URL frequency      | Yes               | Only within local dataset                                       |
| Perceptual hash duplicates | Yes               | Only within local dataset                                       |
| Campaign detection         | No                | Requires multi-collector graph density                          |
| Cross-platform correlation | No                | Requires server-side identity resolution                        |
| Global leaderboards        | No                | Requires server                                                 |

### 5.4 Local SQLite Schema

A subset of the server schema (per research 009): `observations`, `accounts`, `edges`, `media_fingerprints`, `embeddings` tables with identical column definitions but without TimescaleDB hypertables or pgvector indexes (SQLite uses linear scan for vector similarity).

### 5.5 Retention

- Configurable by user: 7, 14, 30, 60, 90 days (default: 30 days).
- Practical storage limit: ~500MB before OPFSCoopSyncVFS performance degrades (per research 010).
- Automatic pruning: oldest observations deleted when approaching the limit.
- User can export local data as JSON before deletion.

---

## 6. Server Pipeline (Tier 2/3)

### 6.1 Sync and Contribution Layer

| Aspect                  | Tier 2 (Server Sync)                                                   | Tier 3 (Anonymous Contribution)                                  |
| ----------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **What leaves device**  | Pseudonymized observations (full schema)                               | Aggregated signals only (counts, hashes, statistical summaries)  |
| **Sync mechanism**      | Delta sync via API; version vector tracks local changes                | Batch upload of aggregated signals at configurable intervals     |
| **Privacy model**       | Keyed HMAC pseudonymization + local DP on behavioral features          | Nebula-style cryptographic thresholding (per research 010)       |
| **Server sees**         | Individual pseudonymized observations                                  | Population-level aggregates; cannot reconstruct individual feeds |
| **Score pushback**      | Updated bot scores, campaign alerts, model weights pushed to extension | Same, but less personalized (no per-observation scoring)         |
| **Sync frequency**      | Configurable (default: every 15 minutes)                               | Configurable (default: hourly batches)                           |
| **Conflict resolution** | Server-authoritative for scores; client-authoritative for preferences  | N/A (append-only aggregates)                                     |

At >100K syncing users, the CRDT-based sync approach (cr-sqlite) is replaced with a server-authoritative model with client-side optimistic updates, as CRDT metadata growth is unbounded with unique writers (per research 011).

### 6.2 Ingestion API (NestJS)

```
Extension/Agent -> HTTPS POST /v1/ingest/observations
    |
    ApiKeyGuard (tier-aware: validates key, resolves tier, enforces rate limit)
    |
    ValidationPipe (class-validator schema validation on IngestObservationDto)
    |
    IngestionController.submit()
    |
    Publish to RabbitMQ: exchange=ingest.raw, routingKey={platform}.{tier}
```

### 6.3 Event Log (TimescaleDB)

The `events` table (per research 009, Section 3.4) is an immutable, append-only hypertable partitioned by `received_at` with 1-day chunks. Every ingestion event is recorded regardless of deduplication outcome. Fields include `event_id`, `received_at`, `collector_id`, `platform`, `platform_post_id`, `event_type`, `payload_hash`, `collector_overlap`, and `raw_payload` (NULLed after 72 hours per data minimization).

### 6.4 RabbitMQ Topology

```
Exchanges (topic type):
    ingest.raw          -> Raw submissions from extensions/agents
    ingest.valid        -> Validated, deduplicated observations
    analysis.ready      -> Observations ready for feature extraction
    analysis.complete   -> Feature extraction complete, ready for scoring
    alerts.trigger      -> Campaign/account alerts for score pushback

Routing keys:
    {platform}.{tier}                    e.g., x_twitter.tier2
    {platform}.{analysis_stage}          e.g., reddit.graph_edges
    alert.{type}.{severity}              e.g., alert.campaign.high

Queues (one per consumer group):
    q.validate          <- ingest.raw.#
    q.dedup             <- ingest.valid.#
    q.trust_score       <- ingest.valid.#
    q.feature.graph     <- analysis.ready.*.graph_edges
    q.feature.url       <- analysis.ready.*.url_resolution
    q.feature.temporal  <- analysis.ready.*.temporal
    q.feature.cognitive <- analysis.ready.*.cognitive
    q.feature.clip      <- analysis.ready.*.clip (Python worker)
    q.feature.stego     <- analysis.ready.*.stego (Python worker, GPU)
    q.feature.ml_score  <- analysis.ready.*.ml_score (Python worker)
    q.feature.llm       <- analysis.ready.*.llm (NestJS LlmEnrichmentConsumer)
    q.alert.push        <- alerts.trigger.#

Dead Letter:
    Each queue has a DLQ with 3 retries + exponential backoff.
    After 3 failures -> quarantine exchange -> q.quarantine for manual inspection.
```

### 6.5 NestJS Microservice Architecture

| Stage                                                                            | Deployment                                                                  | Rationale                                                        |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| API gateway (auth, rate limiting, validation)                                    | In-process NestJS module                                                    | Low latency for HTTP; co-located with guards                     |
| Validation worker                                                                | In-process NestJS module                                                    | Simple schema checks, fast                                       |
| Deduplication worker                                                             | In-process NestJS module                                                    | PostgreSQL UPSERT, fast                                          |
| Trust scoring worker                                                             | In-process NestJS module                                                    | Redis-backed, fast                                               |
| TypeScript feature extraction (graph edges, URL resolution, temporal, cognitive) | Separate NestJS microservice process                                        | CPU-bound, scales independently via HPA                          |
| LLM enrichment (NestJS, server-side dev path)                                    | Separate NestJS microservice process (LlmEnrichmentConsumer, q.feature.llm) | Async, decoupled from hot path; switches to Ollama in production |
| Python feature extraction (CLIP, stego, ML scoring)                              | Separate Python microservice                                                | GPU workers, different runtime, scales independently             |
| Campaign consolidation                                                           | Separate NestJS microservice process                                        | Batch processing, memory-intensive graph operations              |
| Alert / score pushback                                                           | In-process NestJS module (WebSocket gateway)                                | Real-time, event-driven                                          |

### 6.6 Processing Workers

```
ingest.raw
    |
    v
[Validation Worker]
    - Schema validation (class-validator)
    - Rate limit check (per collector)
    - Reject malformed submissions -> DLQ
    |
    v
ingest.valid
    |
    v
[Deduplication Worker]
    - Lookup by (platform, platform_post_id) -> UPSERT into observations
    - If duplicate: increment collector_count, update last_seen_at, update collector_overlap
    - Record event with deduplicated=true
    |
    v
[Trust Scoring Worker]
    - FLTrust-style validation against ground truth dataset (per research 004)
    - Historical consistency check per collector (FLDetector approach)
    - Update collector.trust_score in Redis (fast path) and PostgreSQL (durable)
    |
    v
analysis.ready
    |
    v  (fan-out to feature extraction workers)
    |
    +-->[Graph Edge Worker (TS)]
    |      Extract typed edges: replies_to, reposts, quotes, mentions,
    |      co_posts_text, co_posts_url, co_posts_hashtag, co_timing
    |      -> UPSERT into edges table
    |
    +-->[URL Resolution Worker (TS)]
    |      Resolve shortened URLs (rate-limited at 25/sec per research 001)
    |      -> Update observations.urls
    |
    +-->[Temporal Feature Worker (TS)]
    |      Compute inter-post intervals, burst detection (z-score + IQR)
    |      -> Update accounts.posting_regularity, accounts.avg_post_interval_s
    |
    +-->[Cognitive Tuple Worker (TS)]
    |      Extract WHO/WHAT/WHOM/CITING/SENTIMENT from text_excerpt
    |      -> Update observations.cc_* fields
    |
    +-->[CLIP Worker (Python, GPU)]
    |      Generate CLIP ViT-B/32 embeddings for media
    |      -> INSERT into media_fingerprints.clip_embedding
    |
    +-->[Stego Worker (Python, GPU)]
    |      SRNet/EfficientNet inference on flagged media (per research 007)
    |      -> Update observations.stego_flag, media_fingerprints.stego_*
    |
    +-->[ML Scoring Worker (Python)]
           Account-level bot scoring, content clustering
           -> Update accounts.automation_score, accounts.coordination_score
```

### 6.7 Materialized State in PostgreSQL

The reference schema from research 009 defines seven core tables:

- **`events`**: Immutable append-only event log (TimescaleDB hypertable, 1-day chunks)
- **`observations`**: Deduplicated canonical observations (TimescaleDB hypertable, 7-day chunks)
- **`accounts`**: Account profiles with coordination and automation scores
- **`edges`**: Typed coordination graph (directed, weighted, timestamped)
- **`campaigns`**: Consolidated campaign objects with supersession chains
- **`media_fingerprints`**: Perceptual hashes and CLIP embeddings
- **`embeddings`**: DP-noised text embeddings via pgvector (separate from hypertables due to columnstore incompatibility)
- **`collectors`**: Contributor profiles with trust scoring

Supporting views: `v_active_campaigns`, `v_unclustered_suspicious_accounts`, `v_collector_leaderboard`.

### 6.8 Redis Usage

| Use case                     | Data structure                         | TTL                                                 |
| ---------------------------- | -------------------------------------- | --------------------------------------------------- |
| Bot/coordination score cache | `HASH score:{platform}:{pseudonym_id}` | 1 hour                                              |
| Session tracking             | `STRING session:{session_id}`          | 24 hours                                            |
| Rate limiting                | `SORTED SET ratelimit:{api_key}`       | Per-window                                          |
| Feature extraction dedup     | `SET processed:{event_id}`             | 24 hours                                            |
| Socket.IO room adapter       | Internal socket.io adapter channels    | N/A (adapter use only — not a business message bus) |

### 6.9 GDPR Deletion Flow

```
Deletion request received (DSAR or retention policy trigger)
    |
    v
1. Soft-delete: SET deleted_at=now(), deletion_reason='...'
   on observations, accounts, edges, embeddings, media_fingerprints, collectors
    |
    v
2. Regulatory hold check: if pending investigation or regulatory hold,
   pause at soft-delete stage (retain for legal obligation period)
    |
    v
3. Hard-delete (after hold period or immediately if no hold):
   - DELETE FROM embeddings WHERE observation_id IN (...)
   - DELETE FROM media_fingerprints WHERE observation_id IN (...)
   - DELETE FROM edges WHERE source_id IN (...) OR target_id IN (...)
   - DELETE FROM observations WHERE observation_id IN (...)
   - DELETE FROM events WHERE observation_id IN (...)  -- NULL raw_payload, retain event metadata
   - DELETE FROM accounts WHERE account_id IN (...) AND observation_count = 0
    |
    v
4. Campaign supersession: if deleted data was part of a campaign,
   campaign retains aggregated statistics (counts, scores, narrative summaries)
   but all references to individual observations are removed.
   A supersession record documents the deletion.
    |
    v
5. Audit trail: deletion event logged with timestamp, scope, reason.
   Audit records are retained per legal retention requirements.
```

### 6.10 LLM Enrichment Pipeline

LLM enrichment runs asynchronously after observation storage. It never blocks the ingestion hot path.

#### Four LLM Paths

| Path                         | Where             | Model                                              | Data exposure                                                         |
| ---------------------------- | ----------------- | -------------------------------------------------- | --------------------------------------------------------------------- |
| **Server-side (dev)**        | Python LLM worker | Anthropic Claude Haiku/Sonnet (API)                | Pseudonymized text_excerpt to Anthropic                               |
| **Server-side (production)** | Python LLM worker | Ollama + Mistral-7B or Llama-3.2 (self-hosted GPU) | Stays within infrastructure                                           |
| **Extension BYO cloud key**  | Browser extension | User's OpenAI/Anthropic/Groq key                   | Extension → provider directly; Dissipate receives only derived labels |
| **Extension BYO Ollama**     | Browser extension | User's local Ollama instance (localhost:11434)     | Never leaves device; fully private                                    |

#### Provider Abstraction

```typescript
interface LLMProvider {
  type: 'anthropic' | 'openai-compatible' | 'ollama';
  baseUrl: string; // e.g. https://api.anthropic.com | http://localhost:11434
  model: string; // claude-haiku-4-5 | mistral | llama3.2
  apiKey?: string; // absent for local Ollama
}
```

Groq, Together AI, and OpenRouter all use the `openai-compatible` adapter. Only derived data (labels, scores) syncs to the server from BYO paths — raw content never reaches Dissipate.

#### Structured Output Schema

All LLM enrichment returns schema-strict JSON (function calling / structured output API). This prevents prompt injection from surviving the output boundary.

```json
{
  "narrative_category": "immigration | election_integrity | health | economic | military | social_unrest | other",
  "emotional_valence": "fear | anger | outrage | hope | neutral | pride",
  "tone_labels": ["authoritative", "urgent", "conspiratorial", "reassuring"],
  "authenticity_signals": ["template_phrasing", "unusual_posting_time", "copied_talking_point"],
  "key_claims": ["Border crime up 200%"],
  "language": "en",
  "cc_who": "...",
  "cc_what": "...",
  "cc_about_whom": "...",
  "cc_citing": "...",
  "cc_sentiment": "negative"
}
```

#### Cost Controls

| Control                      | Implementation                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| **Content-hash dedup cache** | Redis: same content hash → one LLM call; N users sharing same post = 1 API call            |
| **Trust threshold gate**     | Only enrich observations from collectors with trust_score > 0.1                            |
| **Batch requests**           | Buffer up to 20 observations; single LLM API call with structured batch prompt             |
| **Model tiering**            | Haiku/Mistral-7B for extraction; large model only for analyst-facing synthesis (~100x/day) |
| **BYO quota warning**        | Extension settings UI shows estimated token burn rate before enabling BYO key              |

#### BYO Key Consent

When a user enables the BYO key path in the extension, they see an explicit consent prompt:

> "You are sending post content from your feed to [Provider Name]. Dissipate does not receive this content — only the analysis results (labels, scores) are synced to our servers if you are on Tier 2. Your API key is stored locally and never transmitted to Dissipate."

For BYO Ollama: no consent prompt needed (data never leaves device).

### 6.11 Analyst Review Queue (Human-in-the-Loop)

Tier 2 users receive updated scores within seconds of server-side analysis. Score and alert events travel through RabbitMQ to the WebSocket gateway; Redis is used only as the socket.io multi-pod adapter, not as a message bus.

```
Observation ingested -> feature extraction -> score / campaign alert produced
    |
    v
Worker publishes to alerts.trigger exchange (RabbitMQ)
    routing key: alert.{type}.{severity}
    |
    v
q.alert.push queue (durable, DLQ-protected, 3 retries + backoff)
    |
    v
WebSocket Gateway (NestJS) consumes q.alert.push
    @socket.io/redis-adapter fans out to all gateway pods
    |
    v
Extension updates local SQLite with server-computed scores
```

### 6.12 Score Pushback

Score pushback is event-driven via RabbitMQ, delivered through the NestJS WebSocket gateway to connected extensions. Redis is the socket.io room adapter only — it carries no business messages directly.

```
Server-side score update (bot score, coordination score, campaign alert)
    |
    v
Worker publishes to alerts.trigger exchange
    routing key: alert.score.{severity} | alert.campaign.{severity}
    |
    v
q.alert.push (durable queue, DLQ after 3 retries)
    |
    v
WebSocketGateway (NestJS, @WebSocketServer)
    consumes q.alert.push via @nestjs/microservices
    uses @socket.io/redis-adapter for multi-pod fan-out
    |
    v
Connected extensions receive ScorePushbackDto:
    {
      type: 'score_update' | 'campaign_alert' | 'model_update',
      entity_type: 'account' | 'observation' | 'campaign',
      entity_id: string,
      scores: { automation: number, coordination: number },
      campaign?: { id: string, name: string, confidence: number },
      timestamp: string
    }
```

---

## 7. Analysis Engine

### 7.1 Layer 1: Statistical Detection (Near-Real-Time)

Deterministic methods running on every ingested observation. Regex plus arithmetic, never LLM (per delta dump item 11).

| Method                     | Signal                                                                 | Implementation                                                                                             |
| -------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Temporal co-action**     | Posts by different authors within a configurable window (default: 30s) | Sliding window query on `observations.observed_at` grouped by `platform_author_id`                         |
| **Anomaly detection**      | Abnormal posting frequency, engagement ratio outliers                  | Z-score and IQR on `accounts.avg_post_interval_s`, Isolation Forest on high-dimensional behavioral vectors |
| **Burst detection**        | Sudden spikes in hashtag/URL/narrative volume                          | Time-series anomaly detection on TimescaleDB continuous aggregates                                         |
| **Co-tweet detection**     | Identical text from different authors                                  | Exact match on `observations.text_hash` (hash index)                                                       |
| **Co-link detection**      | Same URL shared by 3+ authors within 1h                                | GIN index query on `observations.urls` with temporal window                                                |
| **Co-reply detection**     | Multiple accounts replying to the same target within a window          | Query on `observations.reply_to_id` grouped by target                                                      |
| **Account age clustering** | Burst of accounts created within the same narrow window                | Query on `accounts.platform_created_at` with density check                                                 |

### 7.2 Layer 2: Graph Analysis (Batch)

Graph algorithms run on periodic batch cycles (configurable: every 15 minutes to 1 hour). Data is exported from the `edges` table to in-memory graph libraries (NetworkX, igraph, leidenalg) for analysis.

| Algorithm                              | Purpose                                                                                            | Implementation                                                                                                                 |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Leiden community detection**         | Identify coordinated clusters with higher resolution than Louvain                                  | `leidenalg` + igraph (NetworkX does not implement Leiden natively), run on time-windowed subgraphs                             |
| **Density-aware walks**                | Campaign detection in large engagement networks (per research 002, Gopalakrishnan et al. 2025)     | Random weighted walks biased by local density, encoded via Skip-gram                                                           |
| **Cascade position analysis**          | Distinguish organic spread from coordinated amplification (per research 002, Tardelli et al. 2025) | Measure cascade depth distribution per account; coordinated accounts cluster near root                                         |
| **Cross-platform identity clustering** | Link accounts believed to be the same entity across platforms                                      | Cosine similarity on profile embeddings (handle + bio + CLIP avatar); threshold 0.92 as starting point (per delta dump item 5) |

**Time-windowed graphs**: All graph analysis operates on time-windowed subgraphs to bound computational cost and reflect temporal dynamics:

- 24-hour window: real-time campaign detection
- 7-day window: campaign evolution tracking
- 30-day window: long-running campaign identification

### 7.3 Layer 2.5: Causal Analysis

Convergent Cross Mapping (CCM) applied to detected clusters to distinguish genuine coordination from organic virality (per research 002; see also CCM literature, e.g. Sugihara et al., Science 2012). Correlation does not imply coordination; CCM tests for causal dependencies in the time series of cluster members' posting patterns. Clusters that show strong causal coupling are elevated in confidence; clusters showing only correlation are flagged as potential false positives.

### 7.4 Layer 3: ML Classification (Batch)

| Task                               | Model                                                  | Where it runs          | Frequency              |
| ---------------------------------- | ------------------------------------------------------ | ---------------------- | ---------------------- |
| **Account scoring**                | Fine-tuned classifier (MLP/XGBoost, <100MB)            | Python ML worker       | On each account update |
| **Content clustering**             | K-means / HDBSCAN on DP-noised embeddings              | Python ML worker       | Hourly batch           |
| **Media fingerprint coordination** | CLIP similarity clustering + perceptual hash matching  | Python ML worker (GPU) | Hourly batch           |
| **Narrative clustering**           | Sentence embedding clustering with topic labeling      | Python ML worker       | Daily batch            |
| **Extraction / classification**    | Small models (7B-13B) for structured extraction        | Python ML worker       | Per-observation        |
| **Synthesis**                      | Large model only for analyst-facing campaign summaries | Python ML worker       | On demand (~100x/day)  |

Per delta dump item 10: use small fine-tuned models for ingestion-side work; reserve large models for analyst-facing synthesis only.

### 7.5 Layer 4: Campaign Consolidation

Clusters, edges, and scored accounts are rolled into campaign objects (per delta dump item 8, research 008).

```
Campaign object:
    - Stable identity (UUID, slug)
    - Narrative arc (primary narratives, hashtags, URLs, target entities)
    - Member accounts (list of pseudonymized account IDs)
    - Evidence chains (typed edges with confidence scores)
    - Temporal extent (first_activity, last_activity, peak_activity, duration)
    - Coordination characteristics (types, mean_time_delta, composite score)
    - Confidence breakdown (structural, temporal, content, behavioral)
    - Supersession chain (supersedes_id, superseded_by_id, merge_source_ids)
    - Status lifecycle: detected -> under_review -> confirmed/disputed -> superseded/retracted -> archived
```

Campaign objects are the primary analyst-facing entity. Posts are storage; campaigns are product (per research 008).

### 7.6 Three-Lane Retrieval

Adapted from SimpleMem (per delta dump item 3, research 008). For CIB queries, the symbolic lane is weighted highest.

| Lane                 | Index                                                                                                          | Best for                                          | Weight for CIB |
| -------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------- |
| **Dense (semantic)** | pgvector HNSW on `embeddings.embedding`, `media_fingerprints.clip_embedding`, `accounts.profile_embedding`     | Semantic similarity, narrative matching           | 0.2            |
| **Lexical**          | pg_trgm GIN on `observations.text_excerpt`; GIN on `hashtags`, `urls` arrays                                   | Fuzzy text matching, hashtag/URL lookup           | 0.3            |
| **Symbolic**         | B-tree on `platform`, `platform_author_id`, `obs_type`, `observed_at`, `cascade_root_id`, `coordination_score` | Structured coordination queries, temporal windows | 0.5            |

### 7.7 MMR Reranking

Maximal Marginal Relevance (Carbonell & Goldstein, SIGIR 1998) applied to merged retrieval results before presentation (per delta dump item 4). Without MMR, analyst dashboards show 50 near-identical copies of the same bot post. MMR penalizes each candidate's score by its similarity to already-selected candidates, producing a diverse cross-section of the campaign.

```
score(d) = lambda * relevance(d) - (1 - lambda) * max_sim(d, selected)
```

Default `lambda = 0.7` (favor relevance over diversity). Tunable per query type.

---

## 8. Cybernetic Feedback Loop

### 8.1 Sense -> Analyze -> Diagnose -> Adapt -> Protect

Per research 004 (Rauba et al., NeurIPS 2024): reason-aware adaptation outperforms reason-agnostic concept drift methods. The system must diagnose _why_ patterns are changing, not just detect _that_ they changed.

```
SENSE                    ANALYZE                  DIAGNOSE
Collect signals from     Detect patterns +        Why are patterns
extension + community    model performance        changing?
                         drift                    (adversary vs. organic
                                                  platform change vs.
                                                  real-world event)
    |                        |                        |
    v                        v                        v
ADAPT                    PROTECT
Retrain models,          Defend the learning
adjust thresholds,       loop itself
update detection         (adversarial robustness,
rules, push updated      Sybil detection,
weights to extensions    poisoning detection)
    |                        |
    +------------------------+
    |
    v
All outputs are events in the event log -> auditable
```

### 8.2 Reason-Aware Drift Detection

When model performance degrades, the system classifies the cause:

| Cause                        | Diagnosis signal                              | Response                                          |
| ---------------------------- | --------------------------------------------- | ------------------------------------------------- |
| **Adversary tactic shift**   | Known campaigns evolve; new evasion patterns  | Retrain with new examples; update detection rules |
| **Platform change**          | Selector breakage; API field changes          | Update adapters; push new selectors               |
| **Organic behavioral shift** | Real-world event causes correlated posting    | Adjust thresholds; suppress false positives       |
| **Data quality degradation** | Collector churn; coverage gaps                | Alert on coverage metrics; recruit collectors     |
| **Model staleness**          | Gradual accuracy decay without specific cause | Scheduled retraining on expanded ground truth     |

### 8.3 Community Feedback Integration

Validated detections (analyst-confirmed campaigns) feed back into the ground truth dataset for model retraining. Community Reports of false positives/negatives are weighted by contributor trust score and reviewed before incorporation.

### 8.4 Adversarial Protection of the Loop

The learning loop is itself an attack surface (per research 004, Li et al. 2022). Defenses:

- FLTrust-style trust bootstrapping against curated ground truth (per research 004)
- Historical consistency scoring for contributors (FLDetector approach)
- Model update validation before deployment (performance on held-out test set must not degrade)
- Rollback capability for model weights (FedRecover-style, per research 004)

---

## 9. Privacy & Compliance

### 9.1 GDPR Compliance Framework

| Requirement                             | Implementation                                                                                                   |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Lawful basis**                        | Legitimate interest (Article 6(1)(f)) for public-interest research; documented balancing test (per research 003) |
| **Data minimization (Art. 5(1)(c))**    | Collect only metadata + fingerprints; process-and-discard text; no images/video stored                           |
| **Pseudonymization (Art. 32)**          | Keyed HMAC on all identifiers at point of collection (in extension, before transmission)                         |
| **Consent (extension users)**           | Informed opt-in with granular tier selection; changeable anytime                                                 |
| **Third-party data subjects**           | Legitimate interest balancing test documented; only publicly posted content processed                            |
| **Data controller obligations**         | DSAR handling procedures, breach notification plan, DPO designation                                              |
| **Right to deletion (Art. 17)**         | Hard-delete across all indexes with supersession chains (see Section 6.9)                                        |
| **Cross-border transfers**              | Standard contractual clauses if processing outside EU                                                            |
| **Data protection by design (Art. 25)** | Privacy-by-design architecture; pseudonymization at collection; DP noise before storage                          |

### 9.2 ENISA / NIS2 Alignment

Per research 003: ENISA Cybersecurity Threat Landscape Methodology (updated August 2025) lists social media as a valid external intelligence source. NIS2 Implementation Guidance (November 2024) requires security measures for entities processing intelligence data, applicable to the central server infrastructure.

### 9.3 Privacy-by-Design

```
Collection point (extension):
    1. Raw text -> embedding model -> DP noise (calibrated epsilon) -> store noised embedding
    2. Raw text -> SHA-256 hash -> store hash only
    3. Raw text -> cognitive tuple extraction -> store tuple only
    4. Raw text -> DISCARDED (never stored persistently)
    5. Platform user ID -> HMAC(id, local_key) -> store pseudonym only
    6. Behavioral features -> local DP noise (Laplace mechanism) -> store noised features
    7. Media -> perceptual hash + CLIP embedding -> store fingerprints only; media discarded
```

### 9.4 dp_epsilon NOT NULL Constraint

The `embeddings` table enforces that all stored embeddings have a documented privacy budget:

```sql
-- Privacy enforcement: dp_epsilon must be NOT NULL
-- Added as application-level validation in the embedding insertion path.
-- Any embedding stored without a dp_epsilon value violates the privacy invariant.
-- CI test asserts: SELECT COUNT(*) FROM embeddings WHERE dp_epsilon IS NULL = 0
```

This is enforced at the application layer (NestJS validation pipe) and verified by CI tests (see Section 9.5).

### 9.5 Privacy Invariant as CI Test

Per delta dump item 13 and research 008: the privacy invariant is enforced architecturally, not by policy.

```yaml
# .github/workflows/privacy-invariant.yml
privacy-invariant-test:
  runs-on: ubuntu-latest
  steps:
    - name: Assert no API endpoint leaks raw text
      run: npm run test:privacy:no-raw-text

    - name: Assert no API endpoint leaks un-noised embeddings
      run: npm run test:privacy:no-raw-embeddings

    - name: Assert no API endpoint leaks HMAC keys
      run: npm run test:privacy:no-hmac-keys

    - name: Assert dp_epsilon NOT NULL on all embeddings
      run: npm run test:privacy:dp-epsilon-not-null

    - name: Assert pseudonymized identifiers on all responses
      run: npm run test:privacy:pseudonymized-ids
```

These tests block merges. A future commit that accidentally adds an admin endpoint leaking raw data is caught before it ships.

### 9.6 TEE Enforcement (Mature Platform)

Per delta dump item 14 and research 008: Trusted Execution Environments (Intel SGX, AMD SEV, AWS Nitro Enclaves) provide hardware-level enforcement of the privacy invariant. The DP-noising and HMAC steps run inside an enclave where the server operator cannot inspect memory. Deferred to mature platform phase; application-level pseudonymization with strong access controls is sufficient early.

### 9.7 Tier Privacy Properties

| Property                                | Tier 1 (Local)              | Tier 2 (Sync)                                             | Tier 3 (Anonymous)                                                          |
| --------------------------------------- | --------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------- |
| Data leaves device                      | No                          | Yes (pseudonymized observations)                          | Yes (aggregated signals only)                                               |
| Server sees raw observations            | No                          | Yes (pseudonymized)                                       | No                                                                          |
| Server sees individual feed composition | No                          | Partially (pseudonymized)                                 | No                                                                          |
| GDPR data controller applies            | No                          | Yes                                                       | Partial (aggregated data may not constitute personal data per EDPB 01/2025) |
| Platform can detect collector           | No (zero Dissipate traffic) | Minimal (sync traffic to Dissipate servers, not platform) | Minimal (batch uploads)                                                     |
| Re-identification risk                  | None (local only)           | Low (HMAC pseudonyms, no raw text)                        | Minimal (aggregated signals, Nebula thresholding)                           |
| User value                              | Personal feed analysis      | + Global intelligence, score updates                      | + Community contribution rewards                                            |

### 9.8 ENISA Technical Requirements

Per research 012 (ENISA encryption and security best practices, 2026-05-17), mapping to GDPR Articles 32(1)(a), 25, and NIS2 Article 21(2)(h).

#### Mandatory Algorithm Standards

| Primitive                          | Minimum standard                                              | Notes                                                                      |
| ---------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **Symmetric encryption (at rest)** | AES-256-GCM                                                   | Authenticated encryption; ENISA recommends 256-bit for all new deployments |
| **Asymmetric / key exchange**      | RSA-3072+ or ECDSA P-256                                      | RSA-2048 is end-of-life by 2030; use RSA-3072 or ECDSA                     |
| **Hashing**                        | SHA-256 or SHA-3-256                                          | SHA-1 and MD5 are forbidden                                                |
| **Transport**                      | TLS 1.3 (mandatory), TLS 1.2 (fallback with AEAD suites only) | TLS 1.0/1.1 disabled                                                       |
| **Internal mTLS**                  | TLS 1.3 with mutual certificate authentication                | All internal service-to-service traffic: API ↔ workers ↔ DB                |
| **Key size (HMAC)**                | HMAC-SHA256 with 256-bit key minimum                          | HMAC keys generated via CSPRNG, never derived from passwords               |

#### Encryption at Rest

| Component          | Implementation                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| PostgreSQL         | Transparent Data Encryption (TDE) or filesystem-level encryption (LUKS/dm-crypt)                    |
| Redis              | Encrypted at rest (cloud-managed: ElastiCache with encryption, or Redis with filesystem encryption) |
| SQLite (extension) | SQLite WASM store encrypted via AES-256-GCM wrapper (user-controlled key)                           |
| Backups            | AES-256-GCM encrypted before storage; encryption key stored separately from backup                  |

#### Envelope Encryption (Key Management)

ENISA requires layered key management. HMAC and encryption keys are not stored directly in application config.

```
Data Encryption Key (DEK)           - AES-256-GCM, ephemeral, rotated per data partition
    |
    encrypted by
    |
Key Encryption Key (KEK)            - AES-256-GCM, stored in HSM or cloud KMS (AWS KMS / GCP Cloud KMS)
    |
    protected by
    |
Master Key                          - HSM hardware root of trust
```

The application never sees the KEK or Master Key. Only DEK-encrypted data is in the application layer.

#### DPIA Requirement

Article 35 triggers because Dissipate systematically monitors publicly accessible areas of social media at scale (Art. 35(3)(c)). A Data Protection Impact Assessment must be completed and documented before processing Tier 2/3 data from users in the EU. DPIA must address: risk of re-identification through pseudonym linkage, risk of incorrect CIB attribution, risk of chilling effect on legitimate political speech.

#### Article 34(3)(a) Encryption Exemption

Article 34(3)(a) allows an organization to avoid notifying data subjects after a breach if encryption was applied and keys were uncompromised. To rely on this exemption, Dissipate must satisfy four conditions:

1. Only recommended algorithms are used (AES-256, TLS 1.3, SHA-256 — documented above)
2. Keys were uncompromised at the time of the breach
3. Encryption was applied comprehensively (no plaintext fallback paths)
4. Implementation followed recognized standards (ENISA, NIST)

These conditions must be verified in the incident response playbook.

#### Post-Quantum Cryptography Readiness

NIST has finalized PQC standards (ML-KEM / Kyber, ML-DSA / Dilithium). While not required immediately, Dissipate must:

- Document cryptographic primitives in an inventory (enables migration planning)
- Avoid cryptographic designs that are difficult to migrate (e.g., bespoke KDFs)
- Monitor ENISA PQC transition guidance (target: PQC-ready by 2030)

### 9.9 HMAC Key Management

HMAC pseudonymization is the privacy backbone. Compromise of the HMAC key renders all pseudonyms linkable to real identities — it is effectively a data breach under GDPR Article 33.

#### Key Lifecycle

| Phase                  | Specification                                                                                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Generation**         | CSPRNG-generated 256-bit key; never derived from passwords or environment variables                                                       |
| **Storage**            | Stored in cloud KMS or HashiCorp Vault; never in application config, environment files, or source control                                 |
| **Injection**          | Injected at runtime via Kubernetes Secret (mounted as file, not env var)                                                                  |
| **Rotation schedule**  | Annually, or immediately on suspected compromise                                                                                          |
| **Rotation procedure** | Generate new key → re-pseudonymize all stored identifiers in a background migration → verify new pseudonyms → retire old key → update KMS |
| **Key separation**     | Separate HMAC keys per data partition (e.g., per-platform or per-year) to bound rotation scope                                            |

#### Key Compromise Response

1. Immediately rotate to a new key (KMS emergency rotation)
2. Treat as a personal data breach — initiate GDPR Article 33 72-hour notification countdown
3. Run re-pseudonymization migration on all affected data
4. Assess whether Art. 34(3)(a) exemption from data-subject notification applies
5. Document in the incident register

#### CI Enforcement

The privacy invariant CI test (Section 9.5) includes:

```yaml
- name: Assert HMAC key never appears in API responses
  run: npm run test:privacy:no-hmac-keys

- name: Assert HMAC key not in environment variable inventory
  run: npm run test:config:key-not-in-env
```

### 9.10 GDPR Deletion: Full Cascade

Hard-delete must cascade across ALL storage locations:

- PostgreSQL tables: observations, accounts, edges, embeddings, media_fingerprints, collectors, events
- pgvector indexes: HNSW indexes are automatically updated on row deletion
- TimescaleDB chunks: rows deleted from hypertable chunks
- Redis cache: keys matching the deleted entity are explicitly DELeted
- RabbitMQ DLQs: messages referencing deleted entities are purged
- Campaign objects: aggregated statistics retained, individual references removed; supersession chain documents the deletion

### 9.11 GDPR Article 22 — Automated Decision-Making Rights

#### Trigger Analysis

GDPR Article 22 applies to decisions "based solely on automated processing" that produce legal effects or "similarly significantly affect" a natural person. Dissipate produces two outputs that are in scope:

1. **Bot scores** — a numeric signal attached to a pseudonymized account identity, indicating the likelihood that the account exhibits inauthentic behavior.
2. **Campaign coordination flags** — membership of a pseudonymized account in a confirmed or under-review campaign object.

Even though Dissipate does not itself suspend, restrict, or penalize accounts, the scores and flags are published to analysts, researchers, trust-and-safety teams, and (via the Global View API) to institutional subscribers. Downstream action taken by a platform or employer on the basis of a Dissipate score constitutes a decision that "significantly affects" the data subject. The Article 22 right therefore attaches to the data subject named in the underlying observation, not only at the point of final enforcement.

The Article 22(2) exceptions are assessed as follows:

| Exception                                                | Dissipate applicability                                                                                                                                                                                                                                                                                    |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Art. 22(2)(a)** — necessary for contract performance   | Not applicable. Dissipate's processing is not a step in a contract with the data subject being scored.                                                                                                                                                                                                     |
| **Art. 22(2)(b)** — explicit consent of the data subject | Not applicable. Dissipate does not obtain consent from the accounts it monitors; monitoring relies on the legitimate interest basis (Section 9.1).                                                                                                                                                         |
| **Art. 22(2)(c)** — Union or Member State law            | Potentially applicable where national law authorises automated profiling for public-interest research or disinformation monitoring; this must be assessed jurisdiction by jurisdiction. In the absence of a confirmed legal basis under (c), Dissipate relies on the human-review defense described below. |

#### Dissipate's Position: Human-in-the-Loop Defense

The primary compliance mechanism is that no Dissipate-originated score or flag produces a legally significant effect without a human analyst exercising judgment. This is enforced by the campaign state machine defined in Section 7.5:

```
detected -> under_review -> confirmed | disputed -> superseded | retracted -> archived
```

Key constraints that constitute meaningful human review for Art. 22 purposes:

- A campaign cannot leave the `detected` state without analyst confirmation. Automated scoring places accounts into `detected`; advancement to `confirmed` requires an analyst to review evidence, apply judgment, and explicitly transition the state.
- An analyst can transition a campaign to `disputed` or `retracted` at any stage. This is the Art. 22 correction mechanism — it is the same workflow used for the objection handling described below.
- Bot scores are advisory inputs to analysts, not automated enforcement decisions. No API response, export, or STIX/TAXII feed carries a score without the associated human-review status of any linked campaign.

This architecture satisfies the "not based _solely_ on automated processing" carve-out: a human decision intervenes before any score is acted upon in a legally significant way.

#### Required Mechanisms

**(a) Data Subject Transparency Notice**

The Privacy Notice must include a dedicated section disclosing:

- That Dissipate performs automated scoring of publicly observable social media behavior.
- The categories of signals used (behavioral metadata, temporal patterns, coordination graph position; never raw content).
- That scores are advisory and are reviewed by human analysts before any action is taken.
- How a data subject can request information about whether they have been scored (see (b) below).

**(b) Art. 21/22 Objection Endpoint**

Dissipate must provide a documented channel through which a data subject can:

1. Request confirmation of whether their pseudonymized account identity appears in any campaign object or bot score record.
2. Object to the processing of their behavioral data.
3. Flag a score or campaign assignment as incorrect.

Implementation: a dedicated contact route (e.g., `privacy@dissipate.io`) backed by an internal DSAR workflow. Submissions are routed to the analyst team. The analyst team has authority to initiate a `disputed` or `retracted` transition in the campaign state machine without requiring a new analyst consensus cycle.

The objection response time is governed by GDPR Article 12(3): one calendar month, extendable to three months for complex requests with notification.

**(c) Dispute and Retract Workflow as the Human Review Mechanism**

The `disputed` and `retracted` states in the Section 7.5 state machine are explicitly the Art. 22 human review mechanism. When a data subject objects:

1. The objection is logged in the incident/DSAR register with a timestamp.
2. An analyst reviews the evidence chain for the relevant campaign object and bot score.
3. If the objection has merit, the analyst transitions the campaign to `disputed` or `retracted`, and flags the associated bot score records for suppression.
4. Suppressed scores are excluded from API responses and all downstream exports.
5. The data subject is notified of the outcome within the Art. 12(3) deadline.

This workflow is recorded in the campaign's audit trail, preserving the full lineage of the objection and resolution for regulatory inspection.

#### Limits of Dissipate's Control

Dissipate cannot prevent third parties — platforms, employers, or other subscribers — from acting on published campaign intelligence independently of the human-review status of the underlying campaign object. Once data is delivered via the Global View API, STIX/TAXII feed, or public dashboard, a downstream actor may take action before an analyst has confirmed or disputed the campaign.

This residual risk must be disclosed in the Privacy Notice. Institutional API subscribers must accept Terms of Service that:

- Prohibit taking automated enforcement action solely on the basis of a Dissipate score without independent human review.
- Require subscribers to propagate retraction notices within 48 hours of receiving a retraction event from the Dissipate API.
- Acknowledge that Dissipate's human-review defense does not extend to downstream misuse of API data.

A retraction event webhook must be implemented: when a campaign is transitioned to `retracted`, all API subscribers who received data referencing that campaign are notified automatically.

---

## 10. Adversarial Defense

### 10.1 Five-Layer Defense Strategy

Per research 004 (FLTrust, FLDetector, FedRecover):

```
Layer 1: Input Validation
    - Schema validation (class-validator on DTOs)
    - Rate limiting per collector (token bucket)
    - Anomaly detection on submission patterns (sudden volume changes, unusual timing)
    - Reject malformed or schema-violating submissions

Layer 2: Cross-Validation
    - Same post observed by multiple independent collectors -> compare submissions
    - Disagreement on fields triggers investigation queue (not automatic discard)
    - Collector overlap ratio tracked per observation

Layer 3: Trust Scoring (FLTrust)
    - Server maintains curated ground truth dataset from known CIB campaigns
      (Meta threat reports, X transparency disclosures)
    - Collector submissions validated against ground truth
    - Trust score derived from cosine similarity between the collector's
      behavioral signal vector and the server's ground-truth reference vector
      (adapted from FLTrust's gradient-cosine mechanism to the non-FL context)
    - Reputation-weighted aggregation: high-trust collectors' data weighted more
    - Requires benign majority; FLTrust tolerates up to ~49% Byzantine clients
      (per Cao et al., NDSS 2021); Dissipate targets < 30% adversarial participation
      as the operational safety bound

Layer 4: Poisoning Detection
    - Statistical anomaly detection on collector behavior over time
    - Sudden changes in submission patterns -> flag for review
    - Sybil detection via behavioral fingerprinting of collectors:
      submission timing patterns, platform coverage, IP/fingerprint clustering
    - FLDetector-style historical consistency scoring

Layer 5: Recovery (FedRecover-style)
    - Post-attack recovery using historical gradient information
    - Rollback model weights to pre-poisoning state
    - Retroactively remove poisoned data and re-derive downstream analysis
    - Full audit trail for all data lineage decisions
```

### 10.2 Prompt Injection Defense

Per delta dump item 15: adversaries may submit posts containing prompt-injection payloads targeting the synthesis layer.

| Defense                          | Implementation                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Content sandboxing**           | User-generated content enclosed in clearly delimited blocks (`<user_content>...</user_content>`) in all LLM prompts |
| **Structured schema extraction** | LLM outputs constrained to strict JSON schemas (function calling / structured output)                               |
| **Guardrail model**              | Small classifier runs before synthesis model to detect injection attempts                                           |
| **Input/output validation**      | Campaign labels and confidence scores validated against expected ranges; anomalous outputs trigger human review     |

### 10.3 Sybil Detection

Behavioral fingerprinting of collectors to detect coordinated Sybil accounts:

- Submission timing entropy (Sybils tend to submit at regular intervals)
- Platform coverage overlap (Sybils share unusual platform combinations)
- Content selection patterns (Sybils select the same posts to submit)
- IP/TLS fingerprint clustering (cautiously; can produce false positives with NAT)

### 10.4 Memory Poisoning

Distinct from data poisoning: memory poisoning targets the persistent knowledge store to influence future LLM synthesis (per delta dump item 15). An adversary submits content designed to survive ingestion and corrupt the synthesis step. Defenses: structured extraction with strict schemas, content sandboxing, guardrail model, and never concatenating raw user content into synthesis prompts.

### 10.5 Red-Teaming Protocol

| Exercise                    | Frequency   | Scope                                                               |
| --------------------------- | ----------- | ------------------------------------------------------------------- |
| **Evasion testing**         | Quarterly   | Can synthetic campaigns evade the detection pipeline?               |
| **Poisoning simulation**    | Quarterly   | Can 5-20% malicious collectors corrupt scores or campaigns?         |
| **Sybil exercises**         | Bi-annually | Can a coordinated group of fake collectors manipulate trust scores? |
| **Prompt injection audit**  | Quarterly   | Can crafted posts reach and influence the synthesis layer?          |
| **Selector breakage drill** | Monthly     | Can platform DOM changes break collection without alerting?         |

---

## 11. Community & Gamification

### 11.1 Reputation System

Per ADR-008: gamification rank and trust score are computed independently. Trust score is a continuous metric derived from verified submission history and directly weights contributor data in the detection pipeline. Gamification rank is a human-readable status label derived from trust score ranges that governs community capability unlocks — it does not feed back into the data aggregation pipeline weight. This decoupling prevents adversaries from exploiting gamification progress to amplify poisoned submissions.

```
trust_score (0.0 - 1.0):
    = w1 * acceptance_rate
    + w2 * consistency_score (agreement with other collectors)
    + w3 * freshness_score (speed of submission)
    + w4 * unique_observation_ratio (first-seen observations are high value)
    + w5 * cross_validation_bonus (submissions independently confirmed)
    - decay_factor * days_since_last_contribution
```

### 11.2 Ranks

| Rank         | Trust Score Range | Capabilities                                          |
| ------------ | ----------------- | ----------------------------------------------------- |
| **Watcher**  | 0.0 - 0.2         | Submit observations; view personal dashboard          |
| **Scout**    | 0.2 - 0.4         | + View basic global statistics                        |
| **Hunter**   | 0.4 - 0.6         | + Flag suspicious accounts; participate in challenges |
| **Sentinel** | 0.6 - 0.8         | + Verify detections; access advanced analytics        |
| **Guardian** | 0.8 - 1.0         | + Review disputed campaigns; mentor new contributors  |

### 11.3 Mission-Driven Framing

Per research 005 (CoSINT, DIS 2023): mission-driven framing ("investigating real misinformation") sustains engagement better than points/badges/leaderboards alone. Dissipate frames contribution as protecting democratic discourse, not as gaming.

### 11.4 Engagement Mechanics

| Mechanic                            | Implementation                                                                                                              | Research basis                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| **Seasonal leaderboards**           | 90-day seasons with reset; prevents stagnation                                                                              | CHI/CSCW meta-analyses                                              |
| **Team challenges**                 | "Investigate campaign X collectively" — decomposed tasks for collaborative investigation                                    | CoSINT (DIS 2023), OSINT Research Studios (CSCW 2024)               |
| **Proof-of-contribution tokens**    | Non-transferable tokens representing validated contributions; redeemable for Pro features or recognition                    | WQCrowd (2023)                                                      |
| **Cross-partisan bridging weights** | Contributions that agree across ideological lines weighted more heavily (per Ovadya & Thorburn bridging algorithm research) | Community Notes vulnerability research                              |
| **Continuous reputation decay**     | Old contributions count less over time; prevents reputation stockpiling                                                     | Community Notes sustainability analysis (Arjmandi-Lari et al. 2024) |
| **CoSINT-style challenges**         | Collaborative CTF competitions for misinformation investigation, with real campaign targets                                 | CoSINT (DIS 2023)                                                   |

### 11.5 Design Principle

Automated detection leads; community validates. Pure crowd-voting is exploitable at 5-20% adversarial participation (Truong et al., arXiv:2511.02615, 2025; per research 005). Community input reinforces algorithmic detection; it does not replace it.

### 11.6 Guardian Governance & Dispute Integrity

#### Problem

Guardians (trust score 0.8–1.0) hold campaign review authority: they can transition a campaign out of `detected` status by confirming or retracting it. FLTrust and FLDetector (Section 9) defend the data aggregation pipeline against poisoned submissions, but they operate on model updates — not on human judgment. A coordinated group of real users who attain Guardian status through legitimate contribution history could systematically suppress valid detections or manufacture false retractions. Because their trust scores are genuinely high, no statistical filter will flag them. This is a social-engineering attack against the governance layer, not the data layer.

#### Quorum Requirements

No single Guardian can change campaign state unilaterally. All transitions out of `detected` require a minimum quorum of independent Guardian reviews:

| Transition                                  | Minimum reviewers | Notes                                             |
| ------------------------------------------- | ----------------- | ------------------------------------------------- |
| `detected` → `confirmed` (confidence < 0.9) | 3                 | Standard quorum                                   |
| `detected` → `retracted`                    | 3                 | Standard quorum                                   |
| `detected` → `confirmed` (confidence ≥ 0.9) | 5                 | High-stakes; broader consensus required           |
| `confirmed` → `retracted`                   | 5                 | Reversal requires stronger consensus              |
| `retracted` → `archived`                    | 5                 | Terminal state; irreversible without staff action |

Quorum is calculated over **independent** reviews only; recused Guardians do not count toward the minimum.

#### Independence Enforcement (Conflict of Interest Recusal)

A Guardian who submitted observations that contributed to a campaign’s detection is recused from reviewing that campaign. Recusal is enforced at query time via a `JOIN` between the reviewing Guardian’s `collector_id` and the set of `collector_id` values attached to the campaign’s contributing observations. Recusal status is recorded alongside every review action (see Audit Trail below). Guardians are notified of recusal when they attempt to open a campaign for review; they are not shown the campaign content beyond the recusal notice.

#### Cross-Partisan Weighting of Dispute Votes

Guardian review votes are weighted by the cross-partisan bridging score defined in Section 11.4. A unanimous decision from a Guardian panel whose members all share the same platform affiliation, geographic region, or narrative cluster is treated as a low-diversity consensus and is not automatically applied. Instead, such decisions are placed in a **staff review queue** with a flag indicating panel homogeneity. This mirrors the Community Notes principle that cross-partisan agreement is a stronger signal than partisan unanimity.

Bridging-weighted consensus is computed as:

```
weighted_vote = Σ (vote_i * bridging_score_i) / Σ bridging_score_i
```

A decision passes when `weighted_vote ≥ 0.66` and panel diversity (measured by normalized entropy across platform/region/cluster dimensions) exceeds a configurable threshold `diversity_threshold` (default: 0.4).

#### Escalation Path

If a quorum panel of 5 Guardians reaches a split decision (3/2) and the diversity threshold is met (ruling out a homogeneity flag), the campaign is escalated to the **staff arbitration queue**. Staff arbitration decisions are authoritative and are recorded as immutable events (see Section 6.3). Staff cannot be recused; they have access to the full review history and all Guardian reasoning notes. Escalation prevents deadlock from being resolved by whichever side submits a third vote fastest.

#### Audit Trail

Every Guardian review action is recorded as an append-only event in the immutable event log (Section 6.3) with the following fields:

| Field                      | Description                                                |
| -------------------------- | ---------------------------------------------------------- |
| `event_id`                 | Unique event identifier                                    |
| `campaign_id`              | Campaign under review                                      |
| `guardian_pseudonym`       | Pseudonymous identifier; not the collector’s real identity |
| `decision`                 | `confirmed`, `retracted`, `abstained`, or `escalated`      |
| `confidence_annotation`    | Guardian-supplied confidence score (0.0–1.0)               |
| `bridging_score_at_review` | Guardian’s bridging score at decision time                 |
| `recusal_status`           | `active` or `recused`; recused records contain no decision |
| `panel_diversity_score`    | Entropy score for the full panel at vote close             |
| `timestamp`                | UTC timestamp of the decision                              |

Audit records are never modified or deleted. Staff arbitration events use the same schema with `guardian_pseudonym = "staff:<staff_id_hash>"`.

---

## 12. Evaluation Framework

### 12.1 Four-Layer Evaluation

Per delta dump item 16 and research 008:

| Layer                              | Metric                                                                                                                      | Ground truth source                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **1. Submission quality**          | Schema conformance rate, deduplication ratio, collector acceptance rate                                                     | Internal quality checks                                     |
| **2. Retrieval precision/recall**  | Precision@K, Recall@K, NDCG on held-out query set with labeled relevant items                                               | Manually labeled evaluation dataset                         |
| **3. Campaign synthesis fidelity** | Do campaign objects accurately represent the underlying coordination pattern? Precision, recall, F1 on campaign membership. | Meta threat disruption reports + X transparency disclosures |
| **4. Analyst time-to-attribution** | Wall-clock time from campaign alert to analyst-confirmed attribution                                                        | Timed analyst exercises on known campaigns                  |

### 12.2 Ground Truth Dataset

Built from publicly available disclosures:

- **Meta Threat Reports**: quarterly CIB takedown reports with disclosed account sets and campaign characteristics
- **X Transparency Disclosures**: released datasets of suspended accounts attributed to state-backed operations (UAE, Cuba, Russia, Venezuela, Iran, China — per IOHunter datasets)
- **EU DisinfoLab investigations**: published cross-platform CIB analyses with identified coordinated networks

### 12.3 Continuous Monitoring Metrics

| Category                  | Metric                                                 | Alert threshold                        |
| ------------------------- | ------------------------------------------------------ | -------------------------------------- |
| **Queue health**          | Per-queue depth (events waiting)                       | > 10K events in any queue              |
| **Consumer lag**          | Time between event publish and consumer ack            | p95 > 30 seconds                       |
| **Processing latency**    | End-to-end time from ingestion to score update         | p50 < 5s, p95 < 30s, p99 < 120s        |
| **Error rates**           | Failed processing / total processing per worker        | > 1% sustained error rate              |
| **WebSocket connections** | Active WebSocket connections to score pushback gateway | Monitor for connection storms          |
| **API response times**    | Per-endpoint latency by tier                           | p95 > 500ms (Free), p95 > 200ms (Pro+) |
| **Model performance**     | Accuracy/F1 on rolling evaluation set                  | > 5% degradation triggers retraining   |
| **Collector coverage**    | Temporal completeness score (gaps in time series)      | > 4h gap on any monitored platform     |
| **Storage growth**        | TimescaleDB chunk sizes, pgvector index size           | Approaching capacity thresholds        |

---

## 13. Scalability Roadmap

### 13.1 Growth Stages

| Stage            | Users      | Events/day | Infrastructure                                                                                                                                                        |
| ---------------- | ---------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **MVP**          | < 1K       | < 100K     | Single PostgreSQL + TimescaleDB node; single RabbitMQ node; 2-3 worker pods; single Redis instance                                                                    |
| **Early Growth** | 1K - 50K   | 100K - 5M  | PostgreSQL read replicas; RabbitMQ 3-node cluster with quorum queues; 5-10 worker pods; Redis sentinel                                                                |
| **Growth**       | 50K - 500K | 5M - 50M   | TimescaleDB compression + continuous aggregates; RabbitMQ Streams for high-throughput paths; 20-50 worker pods; Redis cluster; dedicated GPU nodes for Python workers |
| **Scale**        | 500K+      | 50M+       | Citus sharding (distribution key: platform); Qdrant for vector search; evaluate Kafka for event streaming (keep RabbitMQ for routing); multi-region deployment        |

### 13.2 What Scales Linearly

- Ingestion (stateless validation + dedup workers)
- Feature extraction (embarrassingly parallel per observation)
- Bot scoring (per-account, independent)
- Media fingerprinting (per-media item, independent)

### 13.3 What Does NOT Scale Linearly

**Graph analysis is the hard problem.** Community detection, density-aware walks, and cascade analysis are super-linear in the number of edges. Mitigations:

| Mitigation                 | Impact                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Time-windowed graphs**   | Bound graph size to 24h/7d/30d windows; process windows independently                                   |
| **Platform-partitioned**   | Run graph analysis per-platform first; cross-platform linking as a separate, less frequent pass         |
| **Approximate algorithms** | Leiden (O(n log n)) over Louvain; sampling-based density walks                                          |
| **Materialized campaigns** | Once a campaign is consolidated, subsequent analysis operates on the campaign object, not the raw graph |
| **Incremental updates**    | New edges update existing community assignments rather than recomputing from scratch                    |

### 13.4 TimescaleDB Scaling

Per research 011: single-node TimescaleDB benchmarks to 10B+ rows on commodity hardware.

```
Stage 1 (MVP):      Single node, 1-day event chunks, 7-day observation chunks
Stage 2 (Growth):   Enable compression (compress_after: 2 chunk intervals)
                    Continuous aggregates for dashboard queries (5-35x speedup)
                    Read replicas for analytics workloads
Stage 3 (Scale):    Citus sharding (distribution key: platform)
                    Separate analytics cluster
                    COPY-based bulk ingestion (5x over INSERT)
```

Critical rule: never insert into compressed chunks (triggers decompression-recompression). Set `compress_after` to at least 2x chunk interval (per research 011).

### 13.5 RabbitMQ Scaling

Per research 011 benchmarks:

```
Stage 1 (MVP, <100K events/day):     Single node, classic queues (~22K msg/sec capacity)
Stage 2 (<5M events/day):            3-node cluster, quorum queues (~14K msg/sec single-node baseline)
Stage 3 (<50M events/day):           RabbitMQ Streams (~650K msg/sec on 6-broker)
Stage 4 (>50M events/day):           Evaluate Kafka/Redpanda for event streaming
                                     Keep RabbitMQ for complex routing/task dispatch
```

Critical rules (per research 011):

- Queues are single-threaded; use as many queues as cores for horizontal scale.
- Never share connections between publishers and consumers.
- RabbitMQ is a broker, not a store; deep queues kill throughput.

### 13.6 pgvector to Qdrant Migration

Start on pgvector (per delta dump item 17, research 008). Migrate to Qdrant at ~10M vectors when HNSW index rebuild times or query latency exceed acceptable thresholds. Qdrant provides distributed vector search with replication, but adds operational complexity (separate service, gRPC transport, backup coordination).

### 13.7 Sync Scaling

Per research 011:

```
<1K users:       Delta sync via REST API
1K-100K users:   cr-sqlite for CRDT-based offline-heavy sync
>100K users:     Server-authoritative model with client-side optimistic updates
                 (CRDT metadata growth unbounded with unique writers)
```

---

## 14. Infrastructure & Deployment

### 14.1 Kubernetes Namespaces

| Namespace      | Components                                                                   |
| -------------- | ---------------------------------------------------------------------------- |
| **core**       | NestJS API gateway, ingestion workers, WebSocket gateway, dashboard frontend |
| **data**       | PostgreSQL + TimescaleDB, Redis, RabbitMQ                                    |
| **ml**         | Python ML workers (CPU), Python GPU workers (stego, CLIP)                    |
| **monitoring** | Prometheus, Grafana, OpenTelemetry Collector                                 |

### 14.2 HPA Scaling Triggers

| Workload           | Scaling metric                                          | Target         | Min/Max pods |
| ------------------ | ------------------------------------------------------- | -------------- | ------------ |
| API gateway        | CPU utilization                                         | 60%            | 2 / 20       |
| Validation workers | RabbitMQ queue depth (q.validate)                       | < 1K messages  | 2 / 20       |
| Dedup workers      | RabbitMQ queue depth (q.dedup)                          | < 1K messages  | 2 / 10       |
| TS feature workers | RabbitMQ queue depth (q.feature.\*)                     | < 5K messages  | 2 / 30       |
| Python ML workers  | RabbitMQ queue depth (q.feature.ml_score)               | < 2K messages  | 1 / 10       |
| Python GPU workers | RabbitMQ queue depth (q.feature.clip + q.feature.stego) | < 500 messages | 1 / 5        |
| WebSocket gateway  | Active connections                                      | < 10K per pod  | 2 / 10       |

### 14.3 Deployment Options

| Option                    | Target                                              | Notes                                                           |
| ------------------------- | --------------------------------------------------- | --------------------------------------------------------------- |
| **Self-hosted (primary)** | Researchers, NGOs, privacy-conscious organizations  | Docker Compose for small deployments; Kubernetes for production |
| **Single cloud**          | Default SaaS deployment                             | AWS/GCP/Azure with Terraform                                    |
| **Multi-region**          | Enterprise with latency requirements                | Active-passive replication; single write region                 |
| **On-premise enterprise** | Government, military, highly regulated environments | Air-gapped deployment; all components self-contained            |

### 14.4 Terraform

Cloud-agnostic IaC. Terraform modules for:

- Kubernetes cluster (EKS/GKE/AKS)
- PostgreSQL (RDS/Cloud SQL/Azure Database) with TimescaleDB extension
- Redis (ElastiCache/Memorystore/Azure Cache)
- RabbitMQ (AmazonMQ/self-managed on Kubernetes)
- GPU instances for ML workers
- Networking (VPC, security groups, load balancers)
- DNS and TLS certificates

### 14.5 CI/CD Pipeline

```
Push to feature branch
    |
    v
GitHub Actions:
    1. Lint (ESLint, Prettier)
    2. Type-check (tsc --noEmit)
    3. Unit tests (Jest)
    4. Privacy invariant tests (BLOCKS MERGE on failure)
    5. Integration tests (against test PostgreSQL + RabbitMQ)
    6. Build (Docker images)
    7. Security scan (npm audit, container scan)
    |
    v
Pull request review
    |
    v
Merge to main
    |
    v
Deploy to staging -> smoke tests -> deploy to production (blue/green)
```

---

## 15. API Design (NestJS)

### 15.0 Boilerplate Conventions (NestJS-Boilerplate)

The Dissipate API inherits conventions from the project's NestJS-Boilerplate. All new code must follow these rules.

#### Directory Layout (3-Layer Architecture)

**One intentional divergence from the boilerplate:** Drizzle ORM is used instead of TypeORM. Drizzle provides native pgvector `vector()` column support, ~2x write throughput, and compiles to raw SQL with zero runtime overhead — critical at Dissipate's ingestion scale. All other boilerplate patterns are adopted as-is.

```
src/
├── main.ts
├── app.module.ts
├── config/                    # Configuration
├── shared/                    # Cross-cutting concerns
│   ├── filters/               # GlobalExceptionFilter
│   ├── interceptors/          # ResponseInterceptor
│   ├── guards/                # ApiKeyGuard, JwtAuthGuard
│   ├── pipes/                 # ParseUuidPipe
│   ├── constants/             # http.constant.ts, error-codes.constant.ts
│   └── decorators/            # Custom parameter/method decorators
├── infrastructure/            # External integrations
│   ├── database/              # Drizzle schema files, migrations, repositories
│   ├── queue/                 # RabbitMQ setup (libs/common/rabbitmq/RabbitmqService)
│   ├── cache/                 # Redis via @nestjs/cache-manager
│   └── http/                  # External HTTP API clients
└── app/modules/               # Feature modules (business logic)
    ├── ingestion/
    ├── analysis/
    ├── campaigns/
    ├── accounts/
    ├── dashboard/
    └── community/
```

#### Naming Conventions

| Element        | File name                  | Class name                           |
| -------------- | -------------------------- | ------------------------------------ |
| Module         | `user.module.ts`           | `UserModule`                         |
| Controller     | `user.controller.ts`       | `UserController`                     |
| Service        | `user.service.ts`          | `UserService`                        |
| Drizzle schema | `user.schema.ts`           | `users` (table definition, no class) |
| Request DTO    | `create-user.dto.ts`       | `CreateUserDto`                      |
| Response DTO   | `user.response.dto.ts`     | `UserResponseDto`                    |
| Mapper         | `user.mapper.ts`           | `UserMapper`                         |
| Guard          | `api-key.guard.ts`         | `ApiKeyGuard`                        |
| Interceptor    | `response.interceptor.ts`  | `ResponseInterceptor`                |
| Filter         | `http-exception.filter.ts` | `HttpExceptionFilter`                |

- Files: **kebab-case**
- Classes: **PascalCase**
- Constants: **SCREAMING_SNAKE_CASE**
- Database tables: **snake_case singular** (`observation`, `account`, `campaign_edge`)
- Database columns: **snake_case** (`platform_author_id`, `observed_at`)

#### Service Design Rules

- **Maximum 3 business dependencies** per service class (Logger and ConfigService excluded)
- Constructor injection only — never property injection
- Dependencies declared as `private readonly`
- If a service exceeds 3 dependencies, extract logic into a smaller collaborator class
- Inject interfaces where available, not concrete implementations

```typescript
@Injectable()
export class IngestionService {
  constructor(
    private readonly observationRepository: ObservationRepository,
    private readonly deduplicationService: DeduplicationService,
    private readonly logger: Logger
  ) {}
}
```

#### Error Hierarchy

Errors extend `ApplicationError` from the boilerplate. All throw-sites use domain-specific subclasses, never raw `new Error()`.

```typescript
// Base — from boilerplate shared/errors/application.error.ts
class ApplicationError extends Error {
  constructor(message, traceCode, errorCode, statusCode, debugInfo?) {}
}

// Domain errors
class ObservationNotFoundError extends ApplicationError {} // 404
class CollectorForbiddenError extends ApplicationError {} // 403
class InvalidObservationError extends ApplicationError {} // 400
class ExternalProviderError extends ApplicationError {} // 502
```

#### RFC 9457 Error Response Format

All errors return `Content-Type: application/problem+json` via `GlobalExceptionFilter`:

```json
{
  "type": "urn:error:not-found",
  "title": "Not Found",
  "status": 404,
  "detail": "Observation not found",
  "instance": "/api/v1/observations/abc123",
  "traceCode": "ERR_1715423400000_A1B2C3",
  "errorCode": "NOT_FOUND",
  "timestamp": "2026-05-17T14:30:00.000Z",
  "debugInformation": null
}
```

`debugInformation` is populated only in non-production environments.

#### Response Wrapping

All successful API responses are wrapped in `{ data: T }` via the global `ResponseInterceptor`:

```json
{ "data": { "campaign_id": "...", "confidence": 0.84 } }
```

Pagination adds `{ "data": [...], "meta": { "total": 1234, "page": 1, "pageSize": 20 } }`.

#### DTO Organization

Each module's DTOs are split into request and response subdirectories:

```
ingestion/
├── dto/
│   ├── request/
│   │   └── ingest-observation.dto.ts    # IngestObservationDto
│   └── response/
│       └── ingest-result.response.dto.ts
└── mappers/
    └── observation.mapper.ts            # ObservationMapper
```

#### Request Headers

Standard headers from boilerplate `http.constant.ts` applied to all requests:

| Header             | Purpose                                                                    |
| ------------------ | -------------------------------------------------------------------------- |
| `X-API-Key`        | Extension / API authentication                                             |
| `X-Correlation-ID` | Distributed trace correlation (injected by API gateway if absent)          |
| `X-Request-ID`     | Per-request unique ID (logged, returned in response)                       |
| `Idempotency-Key`  | Idempotent observation submission (prevents duplicate processing on retry) |

#### Testing Structure

Three-tier testing matching boilerplate Jest project configuration:

| Tier        | Location             | Timeout | Dependencies                       |
| ----------- | -------------------- | ------- | ---------------------------------- |
| Unit        | `tests/unit/`        | 5s      | All dependencies mocked            |
| Integration | `tests/integration/` | 30s     | Real PostgreSQL + Redis + RabbitMQ |
| E2E         | `tests/e2e/`         | 120s    | Full stack via Docker Compose      |

Privacy invariant tests run as integration tests and block CI on failure.

### 15.0c Monorepo Structure

NestJS monorepo using `@nestjs/cli` workspaces. API and workers are separate deployable applications sharing common libraries.

```
apps/
  api/            # HTTP + WebSocket server (NestJS)
  worker/         # RabbitMQ consumers (separate deployable, scales independently)
libs/
  domain/         # Shared entities, DTOs, enums, value objects
  common/         # Guards, interceptors, filters, decorators
  queues/         # Queue constants, message schemas, RabbitMQ topology constants
  config/         # ConfigModule setup, validation schemas (Zod)
services/
  python-ml/      # Python ML workers (PyTorch, scikit-learn, NetworkX)
                  # Connects to RabbitMQ and PostgreSQL directly (no NestJS)
                  # Subfolders: clip_worker/, stego_worker/, ml_score_worker/
                  # Each worker uses pika (RabbitMQ) + psycopg2/asyncpg (PostgreSQL)
```

The `apps/worker/` app is a pure `@nestjs/microservices` app with no HTTP server. Separating it allows worker pods to restart (e.g., during model updates) without dropping WebSocket connections on the API pod.

The `services/python-ml/` directory is outside the NestJS monorepo. Python workers connect directly to RabbitMQ (via `pika` or `aio-pika`) and PostgreSQL (via `asyncpg` or `psycopg2`) without going through the NestJS API. They consume from `q.feature.clip`, `q.feature.stego`, and `q.feature.ml_score`, and write results directly to the database via their own connection pool.

### 15.1 Module Structure

```
AppModule (apps/api)
  |
  +-- ConfigModule (global, @nestjs/config + Zod validation schema)
  |
  +-- HealthModule (@nestjs/terminus)
  |     GET /health/live   -> Kubernetes liveness probe
  |     GET /health/ready  -> Kubernetes readiness probe
  |     Checks: PostgreSQL ping, Redis ping, RabbitMQ ping, disk space
  |
  +-- AuthModule
  |     Guards: ApiKeyGuard (tier-aware), JwtAuthGuard (dashboard)
  |     Strategies: ApiKeyStrategy, JwtStrategy, JwtRefreshStrategy
  |     Services: AuthService, ApiKeyService
  |
  +-- IngestionModule
  |     Controllers: IngestionController (POST /v1/ingest/observations)
  |     Services: IngestionService, DeduplicationService
  |     Consumers: ValidationConsumer, DeduplicationConsumer, TrustScoringConsumer
  |
  +-- AnalysisModule
  |     Services: GraphAnalysisService, TemporalAnalysisService, CampaignConsolidationService
  |     Consumers: GraphEdgeConsumer, TemporalFeatureConsumer, CognitiveConsumer
  |
  +-- LlmModule
  |     Services: LlmEnrichmentService, LlmProviderFactory
  |     Consumers: LlmEnrichmentConsumer (reads from q.feature.llm)
  |
  +-- DashboardModule
  |     Controllers: CampaignController, AccountController, TimelineController
  |     Services: CampaignService, AccountService, SearchService
  |
  +-- WebSocketModule
  |     Gateways: ScorePushbackGateway, AlertGateway
  |     Services: SubscriptionService
  |
  +-- AdminModule
        Controllers: CollectorAdminController, SystemHealthController
        Services: CollectorManagementService, MetricsService
```

### 15.2 Guards

```typescript
@Injectable()
export class ApiKeyGuard implements CanActivate {
  // Resolves API key from X-API-Key header
  // Determines tier (free/pro/analyst/enterprise)
  // Enforces rate limits via @nestjs/throttler
  // Attaches tier and collector metadata to request
}

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  // Standard JWT validation for dashboard sessions
  // Used alongside JwtRefreshStrategy for token renewal
}
```

### 15.3 Rate Limiting

Using `@nestjs/throttler` with a custom `ThrottlerGuard` that resolves limits based on API key tier:

```typescript
@Injectable()
export class TierAwareThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Request): Promise<string> {
    return req.apiKey; // Rate limit per API key, not per IP
  }

  protected getThrottlerConfig(req: Request): ThrottlerConfig {
    switch (req.tier) {
      case 'free':
        return { ttl: 1000, limit: 1 }; // 1 req/sec
      case 'pro':
        return { ttl: 1000, limit: 10 }; // 10 req/sec
      case 'analyst':
        return { ttl: 1000, limit: 50 }; // 50 req/sec
      case 'enterprise':
        return { ttl: 1000, limit: 1000 }; // 1000 req/sec
    }
  }
}
```

### 15.4 API Versioning

URI versioning via `VersioningType.URI`:

```typescript
app.enableVersioning({
  type: VersioningType.URI,
  defaultVersion: '1',
  prefix: 'v',
});
```

All endpoints prefixed with `/v1/`. Breaking changes increment to `/v2/` with a deprecation period for `/v1/`.

### 15.5 CORS

```typescript
app.enableCors({
  origin: [
    'chrome-extension://{extension-id}',
    'moz-extension://{extension-id}',
    'https://dashboard.dissipate.io',
  ],
  credentials: true,
});
```

### 15.6 RabbitMQ Message Schemas

```typescript
// Ingest message (published to ingest.raw)
interface IngestMessage {
  event_id: string; // UUID
  collector_id: string; // UUID
  tier: 'tier2' | 'tier3';
  platform: PlatformType;
  observation: RawObservationDto;
  submitted_at: string; // ISO 8601
  extension_version: string;
}

// Routing key: {platform}.{tier}
// Example: x_twitter.tier2, reddit.tier3

// Analysis message (published to analysis.ready)
interface AnalysisMessage {
  observation_id: string; // UUID
  platform: PlatformType;
  analysis_stage: string; // graph_edges, url_resolution, temporal, cognitive, clip, stego, ml_score, llm
  observation: ObservationDto;
  priority: 'high' | 'normal' | 'low';
}

// Routing key: {platform}.{analysis_stage}
// Example: x_twitter.graph_edges, reddit.ml_score

// Alert message (published to alerts.trigger)
interface AlertMessage {
  alert_type: 'score_update' | 'campaign_alert' | 'model_update';
  severity: 'high' | 'medium' | 'low';
  entity_type: 'account' | 'observation' | 'campaign';
  entity_id: string;
  payload: Record<string, unknown>;
  triggered_at: string; // ISO 8601
}

// Routing key: alert.{type}.{severity}
// Example: alert.campaign_alert.high
```

### 15.7 Error Handling

```
Processing failure in consumer:
    |
    Attempt 1: process message
    |  failure
    v
    Attempt 2: process message (after 1s delay)
    |  failure
    v
    Attempt 3: process message (after 5s delay)
    |  failure
    v
    Publish to DLQ exchange with original message + error metadata
    |
    v
    q.quarantine: message available for manual inspection and replay
```

Exponential backoff: 1s, 5s, 25s (3 retries). After exhaustion, message routed to quarantine queue. Quarantined messages retain full context for debugging.

### 15.8 WebSocket Subscription Contract

```typescript
// Client -> Server: subscribe
{
  event: 'subscribe',
  data: {
    channels: [
      { type: 'account', id: '{pseudonym_id}' },
      { type: 'campaign', id: '{campaign_id}' },
      { type: 'alert', severity: 'high' }
    ]
  }
}

// Server -> Client: score_update
{
  event: 'score_update',
  data: {
    entity_type: 'account',
    entity_id: '{pseudonym_id}',
    scores: {
      automation: 0.87,
      coordination: 0.72
    },
    timestamp: '2026-05-17T14:30:00Z'
  }
}

// Server -> Client: campaign_alert
{
  event: 'campaign_alert',
  data: {
    campaign_id: '{uuid}',
    name: '2026-05 Pro-X bot wave',
    status: 'detected',
    confidence: 0.84,
    account_count: 47,
    platforms: ['x_twitter', 'telegram'],
    timestamp: '2026-05-17T14:30:00Z'
  }
}
```

### 15.9 License Key Security

API keys are not bare tokens. Each key is bound to limit scope leakage.

| Control                 | Implementation                                                                                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Storage**             | SHA-256 hash stored in DB; plaintext key shown once at creation                                                                                                      |
| **Per-device binding**  | On first use, key is bound to a `device_fingerprint` (extension UUID + browser fingerprint hash). Subsequent requests from different device fingerprints are flagged |
| **Revocation**          | Keys can be revoked instantly via dashboard; revocation propagates to Redis cache within 5 minutes (TTL-based)                                                       |
| **Rotation**            | Users can rotate their key; old key has a 24h grace period, then revoked                                                                                             |
| **Tier enforcement**    | Key tier is resolved per-request via `ApiKeyGuard`; tier cannot be self-elevated                                                                                     |
| **Compromise response** | Automated: if a key is seen from >3 distinct device fingerprints within 1 hour, it is auto-suspended and the owner is notified                                       |

### 15.10 WebSocket Authentication

WebSocket connections require explicit authentication at the handshake level. Unauthenticated connections are rejected before entering the event loop.

```typescript
@WebSocketGateway({ cors: { origin: allowedOrigins } })
export class ScorePushbackGateway implements OnGatewayConnection {
  async handleConnection(client: Socket): Promise<void> {
    const apiKey = client.handshake.auth?.token ?? client.handshake.headers['x-api-key'];

    if (!apiKey) {
      client.disconnect(true);
      return;
    }

    const meta = await this.apiKeyService.resolve(apiKey);
    if (!meta) {
      client.disconnect(true);
      return;
    }

    // Attach tier + collectorId to socket data for downstream guards
    client.data.collectorId = meta.collectorId;
    client.data.tier = meta.tier;
    client.join(`device:${meta.collectorId}`);
  }
}
```

### 15.11 Configuration Management

All secrets injected at runtime via Kubernetes Secrets. `ConfigModule` validates the full configuration schema at startup — missing or malformed values crash the process before it accepts traffic.

```typescript
// libs/config/app.config.ts
export const AppConfigSchema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  RABBITMQ_URL: z.string().url(),
  HMAC_KEY: z.string().min(64), // hex-encoded 256-bit key — from KMS/Vault
  JWT_SECRET: z.string().min(32),
  ANTHROPIC_API_KEY: z.string().optional(), // only in dev/staging
  OLLAMA_BASE_URL: z.string().url().optional(), // only when self-hosted LLM enabled
});
```

HMAC_KEY is never in `.env` files, never in environment variable listings, and never in CI logs. It is mounted as a file at `/run/secrets/hmac_key` from a Kubernetes Secret and read from disk at startup.

### 15.12 Auth Model

| Client              | Auth method                                        | Token lifetime                  |
| ------------------- | -------------------------------------------------- | ------------------------------- |
| **Extension / API** | API key (`X-API-Key` header)                       | Persistent (revocable)          |
| **Dashboard (web)** | JWT access token + refresh token (HttpOnly cookie) | Access: 15 min; Refresh: 7 days |
| **Enterprise SSO**  | OAuth2 / OIDC (via passport strategies)            | Per IdP configuration           |

---

## 16. Licensing & Open Source

Per research 006:

| Component                                                | License                                 | Rationale                                                                                                                                                                                   |
| -------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Browser extension**                                    | MIT or Apache 2.0                       | Trust requirement: users must be able to audit code that reads their feed. Extension JS is already inspectable. Closed source buys zero adversarial advantage and costs community trust.    |
| **Server / data pipeline**                               | AGPL-3.0                                | Transparency about data handling. GDPR compliance is auditable when code is open. AGPL prevents fork-and-close competitive exploitation (MongoDB/Grafana/Nextcloud precedent).              |
| **Detection algorithms**                                 | Open source (AGPL-3.0, same as server)  | Academic reproducibility and peer review. Papers describe methods; openness enables validation.                                                                                             |
| **Trained model weights / thresholds / detection rules** | Proprietary, continuously updated       | Operational intelligence. Publishing current weights tells adversaries _what_ is currently being detected. Analogous to antivirus: engine is documented, signature database is proprietary. |
| **Curated ground truth dataset**                         | Restricted access (research agreements) | Contains data with potential re-identification risk. Shared via formal data use agreements with academic institutions.                                                                      |

### Legal Advantages

- Open code demonstrates good faith to regulators (per research 006)
- GDPR compliance is provable when processing logic is auditable
- EU Digital Services Act (DSA) alignment: open source supports DSA's intent for researcher data access
- Academic/research framing provides additional legal shelter
- "Our code is public, our methods are peer-reviewed" is a strong defense under challenge

---

## 17. Future Capabilities

### 17.1 Steganographic Detection

Per research 007: sophisticated steganography methods survive social media compression (DCT Residual Modulation, CEDAR algorithm, RASF audio framework). Documented APT usage (APT28, OilRig) demonstrates real-world threat.

```
Phase 1 (integrated with MVP media pipeline):
    Extension: lightweight statistical triage
        - DCT coefficient distribution anomalies
        - Entropy deviation flags
        - Known-stego image matching via perceptual hash database
        |
        v
    If suspicious: flag + send media hash + statistical features

Phase 2 (dedicated GPU workers):
    Server: GPU-accelerated steganalysis
        - SRNet or EfficientNet inference on flagged media
        - Multi-classifier ensemble (trained on library of stego types)
        |
        v
    If confirmed: alert + store in event log
    Coordination signal: multiple accounts sharing media with similar
    stego signatures = high-confidence covert coordination
```

### 17.2 Cross-Platform Identity Resolution at Scale

Extending the cosine-0.92 threshold approach (per delta dump item 5) to handle transliteration, multi-language bios, and avatar variation at millions of accounts. Requires dedicated identity resolution service with blocking/candidate generation to avoid O(n^2) comparisons.

### 17.3 Standalone Desktop Agent

Electron or Tauri application for power users who want headless collection, multi-browser support, or scheduled collection without an open browser. Runs the same adapter pipeline and local SQLite storage.

### 17.4 STIX/TAXII Integration

For Enterprise tier: export campaign objects as STIX 2.1 bundles (Campaign, Threat Actor, Indicator, Relationship objects). Serve via TAXII 2.1 endpoints for integration with enterprise CTI workflows (per research 016; Schlette et al. 2025 in research 005).

### 17.5 TEE Enforcement

Hardware-level privacy enforcement via Intel SGX, AMD SEV, or AWS Nitro Enclaves. DP-noising and HMAC steps execute inside an enclave where the server operator cannot inspect memory (per delta dump item 14, research 008).

### 17.6 HyDE for Analyst Exploration

Hypothetical Document Embedding (per delta dump item 2) to bridge the declarative/interrogative gap in analyst queries. Applied only to the analyst exploration interface, never to the detection pipeline. Risk caveat: HyDE can hallucinate plausible but fictitious CIB patterns, leading analysts toward phantom campaigns (per research 008). Require explicit "hypothetical" labeling in results.

### 17.7 Mobile Coverage (Known Limitation)

#### Architectural constraint

Dissipate's collection layer is built on the Manifest V3 (MV3) browser extension API. MV3 extensions are a desktop-only technology: iOS Safari does not support browser extensions in any form, and Android Chrome does not support extensions in its standard distribution. This means Dissipate cannot observe social media feeds consumed on mobile devices.

Mobile represents a large fraction of total social media consumption globally. This is a known and accepted coverage gap for the MVP and Growth phases.

#### Future paths (post-Growth)

Two potential approaches are under consideration for a future Mobile phase:

**(a) Companion read-only mobile app**

A lightweight iOS and Android application that consumes the Dissipate API. The app would display feed health scores and campaign alerts for accounts the user has previously encountered on desktop. It would not collect new observations — it is a read surface only, surfacing intelligence already gathered by the desktop extension. This approach requires no new collection infrastructure and respects the privacy architecture already in place.

**(b) Mobile browser extension (vendor-dependent)**

Firefox Android already supports browser extensions, including a subset of MV3 APIs. If Chrome for Android or Safari for iOS expands MV3 support in future, a mobile-native extension becomes feasible without re-architecting the collection layer. This path is contingent on browser vendor decisions outside Dissipate's control.

#### Planning horizon

No mobile development is planned in the MVP or Growth phases. The companion app and mobile extension paths will be evaluated at the start of the Mobile phase based on browser vendor support and user demand signals.

---

## 18. Research References

### Research Documents

| #                                                                   | Title                                  | Key topics                                                                                                                      |
| ------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [001](../../research/001-domain-landscape.md)                       | Domain Landscape                       | Gap analysis: SIO, CrowdTangle, Botometer collapse; CooRTweet, Coordination Network Toolkit                                     |
| [002](../../research/002-detection-methods.md)                      | Detection Methods                      | Behavioral metadata, DP text analysis, media fingerprinting, interaction networks, hybrid approaches                            |
| [003](../../research/003-privacy-data-engineering.md)               | Privacy & Data Engineering             | EDPB pseudonymization guidelines, HMAC, local DP, GDPR framework, data cleaning                                                 |
| [004](../../research/004-cybernetics-adaptive-systems.md)           | Cybernetics & Adversarial Robustness   | Self-healing ML, FLTrust, FLDetector, FedRecover, cybernetic control loop                                                       |
| [005](../../research/005-gamification-community-monetization.md)    | Gamification & Monetization            | CoSINT, OSINT Research Studios, Community Notes vulnerabilities, CTI SaaS models                                                |
| [006](../../research/006-licensing-open-source-strategy.md)         | Licensing                              | MIT/Apache 2.0 extension, AGPL-3.0 server, proprietary weights                                                                  |
| [007](../../research/007-steganography-detection.md)                | Steganographic Detection               | DCT survival, SRNet, APT28/OilRig usage, browser triage feasibility                                                             |
| [008](../../research/008-retrieval-delta-analysis.md)               | Retrieval Architecture                 | 3-lane retrieval, typed graph edges, privacy CI test, campaign consolidation, delta dump validation                             |
| [009](../../research/009-cross-platform-data-schema.md)             | Data Schema                            | PostgreSQL schema, platform field matrix, TimescaleDB hypertables, pgvector, JSONB extensions                                   |
| [010](../../research/010-local-first-architecture.md)               | Local-First Architecture               | SQLite WASM + OPFS, Transformers.js, tiered consent, Brave Nebula, data cooperatives                                            |
| [011](../../research/011-scalability-monetization.md)               | Scalability & Monetization             | TimescaleDB scaling, RabbitMQ benchmarks, sync architecture, VirusTotal API key model                                           |
| [012](../../research/012-enisa-encryption-compliance.md)            | ENISA Encryption & Compliance          | GDPR Art. 32/25/35 mapping, NIS2 Art. 21, AES-256/TLS 1.3 requirements, DPIA, HMAC key management, PQC readiness                |
| [013](../../research/013-browser-extension-architecture.md)         | Browser Extension Architecture         | MV3 service worker lifecycle, content scripts, OPFS, Transformers.js, ONNX Runtime, selector resilience                         |
| [014](../../research/014-platform-adapter-design.md)                | Platform Adapter Design                | Per-platform DOM patterns, ToS risk, CFAA precedent, selector fragility, adapter interface design                               |
| [015](../../research/015-llm-enrichment-pipeline.md)                | LLM Enrichment Pipeline                | Structured output as injection defense, provider abstraction, cost controls, BYO key consent                                    |
| [016](../../research/016-stix-taxii-threat-intelligence-sharing.md) | STIX/TAXII Threat Intelligence Sharing | STIX 2.1 object model, CIB-to-STIX mapping, TAXII 2.1 server, interoperability limitations                                      |
| [017](../../research/017-operational-security.md)                   | Operational Security                   | Infrastructure threat model, DDoS defense, opsec for a platform that exposes threat actors                                      |
| [018](../../research/018-analyst-ui-ux-patterns.md)                 | Analyst UI/UX Patterns                 | CTI platform UX, analyst cognition, pre-attentive filtering, graph visualization, human-in-the-loop investigation               |
| [019](../../research/019-mathematical-foundations.md)               | Mathematical & Statistical Foundations | Z-score burst detection, IQR outlier bounds, network analysis, information theory, epidemiology, time-series, evenwicht mapping |

### Key Academic Papers by Category

**Detection Methods**

- Mannocci et al. (2024) — "Detection and Characterization of CIB: A Survey" (84 papers, arXiv 2408.01257)
- Minici, Luceri, Fabbri & Ferrara (AAAI 2025) — "IOHunter: Graph Foundation Model for IO" (+20% Macro-F1)
- Gopalakrishnan, Hossain, Elmas & Sarıyüce (ECML-PKDD 2025) — "Density-aware Walks for Campaign Detection" (arXiv 2506.13912)
- Tardelli et al. (2025) — "CIB and Information Spreading on Twitter" (cascade position analysis)
- Cinus et al. (ACM WWW 2025) — "Cross-Platform CIB in the 2024 U.S. Election"
- Luceri et al. (2025) — "CIB on TikTok" (multimedia fingerprinting)
- Jahn et al. (2023) — "Detecting CIB in Likes" (GMM on temporal patterns)

**Privacy**

- Morris et al. (EMNLP 2023) — "Text Embeddings Reveal (Almost) As Much As Text" (Vec2Text inversion attack)
- Feyisetan et al. (ACM TOPS 2024) — "Metric Differential Privacy for Sentence Embeddings"
- EDPB Guidelines 01/2025 — Pseudonymisation
- NIST SP 800-226 (2025) — Differential Privacy Guidelines
- Gadotti et al. (Science Advances 2024) — "Anonymization: The Imperfect Science of Using Data While Preserving Privacy"

**Adversarial Robustness**

- Cao et al. (NDSS 2021) — "FLTrust: Byzantine-Robust FL via Trust Bootstrapping"
- Zhang et al. (KDD 2022) — "FLDetector: Defending FL Against Model Poisoning"
- Cao et al. (IEEE S&P 2023) — "FedRecover: Recovering from Poisoning Attacks"
- Rauba et al. (NeurIPS 2024) — "Self-Healing Machine Learning"

**Community & Gamification**

- Venkatagiri et al. (ACM DIS 2023) — "CoSINT: Collaborative CTF for Misinformation"
- Truong, Wu, Flammini, Menczer & Stewart (arXiv:2511.02615, 2025) — "Community Notes Are Vulnerable to Rater Bias and Manipulation"
- Arjmandi-Lari, Mantzarlis & Stafford (arXiv 2510.00650, 2024) — "Threats to Sustainability of Community Notes on X"

**Local-First & Privacy-Preserving Systems**

- Kleppmann et al. (Onward! 2019) — "Local-First Software"
- Brave Research (2024) — "Nebula: Efficient, Private and Accurate Histogram Estimation"
- Notion (2024) — SQLite WASM migration case study

**Causal Analysis**

- Sugihara et al. (Science 2012) — "Detecting Causality in Complex Ecosystems" (foundational CCM paper)
- Note: the "ACCD Framework (2026)" citation previously referenced here could not be verified (no authors, venue, or preprint identified); removed to avoid citing a hallucinated source.

**Retrieval Architecture**

- Carbonell & Goldstein (SIGIR 1998) — Maximal Marginal Relevance
- Gao et al. (ACL 2023) — HyDE (Hypothetical Document Embedding)
- SimpleMem (arXiv 2601.02553) — Intent-aware retrieval planning
