# Ingestion Service — Component Specification

**Date**: 2026-05-17
**Version**: 1.0
**Status**: Draft
**Component**: `apps/api` (Ingestion modules)
**Depends on**: Data Layer (TimescaleDB schema), RabbitMQ topology, `libs/domain`, `libs/queues`

---

## Table of Contents

1. [Purpose & Responsibilities](#1-purpose--responsibilities)
2. [NestJS Module Structure](#2-nestjs-module-structure)
3. [API Endpoints](#3-api-endpoints)
4. [Validation Pipeline](#4-validation-pipeline)
5. [RabbitMQ Publishing](#5-rabbitmq-publishing)
6. [TimescaleDB Write Pattern](#6-timescaledb-write-pattern)
7. [Collector Authentication](#7-collector-authentication)
8. [GDPR Deletion Flow](#8-gdpr-deletion-flow)
9. [Error Handling & Resilience](#9-error-handling--resilience)
10. [Configuration](#10-configuration)
11. [Testing Approach](#11-testing-approach)
12. [Dependencies](#12-dependencies)

---

## 1. Purpose & Responsibilities

The Ingestion Service is the HTTP entry point for all pseudonymized observation data flowing from browser extension collectors into the Dissipate server pipeline. Its single responsibility is: **receive, validate, persist, and enqueue**.

### What the Ingestion Service does

- Authenticate collector API keys and enforce per-collector rate limits
- Accept batched pseudonymized observations via `POST /v1/observations/batch`
- Accept Tier 3 aggregated signals via `POST /v1/observations/tier3-signal`
- Validate incoming payloads against the unified observation schema
- Perform a content-hash deduplication check before writing
- Write accepted observations to the `events` hypertable (append-only, every submission) and the `observations` hypertable (deduplicated canonical record) in TimescaleDB via Drizzle ORM
- Publish each accepted observation to RabbitMQ (`ingest.raw` exchange, then `ingest.valid` after dedup passes) for downstream processing
- Handle GDPR erasure requests via `DELETE /v1/collector/data`
- Expose liveness and readiness probes via `GET /health/live` and `GET /health/ready`

### What the Ingestion Service does NOT do

- **No analysis.** It does not compute bot scores, coordination scores, or trust scores. Those live in downstream workers.
- **No campaign management.** Campaign detection and consolidation happen in `AnalysisModule` and dedicated worker processes.
- **No score pushback.** Score delivery to extensions flows through `WebSocketModule` consuming from `alerts.trigger`.
- **No raw text storage.** Text content is never stored. The service receives only hashes, excerpts (DP-noised), embeddings (DP-noised), and metadata.
- **No identity resolution.** Pseudonymized identifiers are stored as received; cross-platform resolution is a downstream concern.
- **No HMAC key validation.** The extension holds HMAC keys locally and never transmits them. The Ingestion Service trusts the pseudonymized outputs as presented and enforces structural format checks, not cryptographic re-derivation.

---

## 2. NestJS Module Structure

The Ingestion Service lives in `apps/api` following the monorepo layout defined in the system design (§15.0c). Each module is under `src/app/modules/` in the `apps/api` application. No service class exceeds 200 lines. Private method extraction follows coding standards: logic extracted to separate repository, validator, publisher, and dedup classes rather than private methods on a god service.

```
apps/api/src/
├── main.ts
├── app.module.ts
└── app/modules/
    ├── collector-auth/              # CollectorAuthModule
    │   ├── collector-auth.module.ts
    │   ├── guards/
    │   │   └── api-key.guard.ts              # ApiKeyGuard
    │   ├── resolvers/
    │   │   └── api-key.resolver.ts           # ApiKeyResolver — hash lookup, tier resolution
    │   ├── rate-limiter/
    │   │   └── collector-rate-limiter.ts     # CollectorRateLimiter — per-key Redis counters
    │   └── dto/
    │       └── collector-meta.dto.ts         # CollectorMetaDto (attached to request by guard)
    │
    ├── observation/                 # ObservationModule
    │   ├── observation.module.ts
    │   ├── controllers/
    │   │   └── observation.controller.ts     # ObservationController
    │   ├── validators/
    │   │   └── observation.validator.ts      # ObservationValidator
    │   ├── dedup/
    │   │   └── observation-dedup.checker.ts  # ObservationDedupChecker
    │   ├── publishers/
    │   │   └── observation.publisher.ts      # ObservationPublisher
    │   ├── repositories/
    │   │   ├── event.repository.ts           # EventRepository
    │   │   └── observation.repository.ts     # ObservationRepository
    │   ├── ingestion/
    │   │   └── observation.ingestion.ts      # ObservationIngestion — orchestrates validate→dedup→persist→publish
    │   └── dto/
    │       ├── request/
    │       │   ├── batch-observation.dto.ts
    │       │   ├── observation-item.dto.ts
    │       │   └── tier3-signal.dto.ts
    │       └── response/
    │           ├── batch-ingest-result.response.dto.ts
    │           └── tier3-ingest-result.response.dto.ts
    │
    ├── deletion/                    # DeletionModule
    │   ├── deletion.module.ts
    │   ├── controllers/
    │   │   └── deletion.controller.ts        # DeletionController
    │   ├── publishers/
    │   │   └── deletion.publisher.ts         # DeletionPublisher
    │   ├── repositories/
    │   │   └── deletion-audit.repository.ts  # DeletionAuditRepository
    │   ├── cascade/
    │   │   └── deletion-cascade.executor.ts  # DeletionCascadeExecutor
    │   └── dto/
    │       ├── request/
    │       │   └── deletion-request.dto.ts
    │       └── response/
    │           └── deletion-result.response.dto.ts
    │
    └── health/                      # HealthModule
        ├── health.module.ts
        └── controllers/
            └── health.controller.ts          # HealthController
```

### Module dependency rules

- `CollectorAuthModule` has no domain dependencies — it only resolves keys and enforces rate limits. It exports `ApiKeyGuard` and `CollectorRateLimiter` for use by `ObservationModule` and `DeletionModule`.
- `ObservationModule` imports `CollectorAuthModule` (for the guard), `DatabaseModule` (Drizzle connection), and `QueueModule` (RabbitMQ connection). It does not import `DeletionModule`.
- `DeletionModule` imports `CollectorAuthModule`, `DatabaseModule`, and `QueueModule`.
- `HealthModule` imports `@nestjs/terminus` and checks PostgreSQL, Redis, and RabbitMQ. No domain dependency.

### Class size enforcement

| Class                     | Responsibility                                      | Max lines |
| ------------------------- | --------------------------------------------------- | --------- |
| `ObservationController`   | HTTP handler, DTO binding, response mapping         | 80        |
| `ObservationIngestion`    | Orchestrates validate → dedup → persist → publish   | 120       |
| `ObservationValidator`    | Schema and field-level validation logic             | 150       |
| `ObservationDedupChecker` | Content hash lookup against `events` table          | 80        |
| `ObservationPublisher`    | Publishes to `ingest.raw` and `ingest.valid`        | 100       |
| `EventRepository`         | INSERT into `events` hypertable                     | 80        |
| `ObservationRepository`   | UPSERT into `observations` hypertable               | 120       |
| `ApiKeyGuard`             | Guard implementation, delegates to `ApiKeyResolver` | 60        |
| `ApiKeyResolver`          | Hash lookup, cache check, tier resolution           | 120       |
| `CollectorRateLimiter`    | Per-minute and per-day Redis counter logic          | 100       |
| `DeletionController`      | HTTP handler for GDPR deletion                      | 80        |
| `DeletionCascadeExecutor` | Executes cascade deletion across tables             | 150       |
| `DeletionPublisher`       | Publishes deletion event to RabbitMQ                | 60        |

---

## 3. API Endpoints

### 3.1 `POST /v1/observations/batch`

The primary ingestion endpoint. Accepts a batch of pseudonymized observations from a Tier 2 collector.

**Authentication**: `X-API-Key` header (required, Tier 2 collectors only)
**Rate limit**: tier-dependent (see §7.2)
**Idempotency**: `Idempotency-Key` header supported; duplicate submissions within 24h return the cached result

#### Request DTO

```typescript
// dto/request/observation-item.dto.ts
import {
  IsEnum,
  IsString,
  IsNumber,
  IsBoolean,
  IsArray,
  IsOptional,
  IsInt,
  Min,
  Max,
  Length,
  Matches,
  IsISO8601,
  IsUUID,
  ValidateNested,
  ArrayMaxSize,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ObservationItemDto {
  /**
   * Platform identifier. Must be one of the supported platform enum values.
   */
  @IsEnum(PlatformType)
  platform: PlatformType;

  /**
   * HMAC-SHA256 pseudonymized platform post identifier.
   * Format: 64-character lowercase hex string (SHA-256 output size).
   * The server stores this as-is; it cannot reverse it without the local HMAC key.
   */
  @IsString()
  @Length(64, 64)
  @Matches(/^[0-9a-f]{64}$/)
  platform_post_id: string;

  /**
   * HMAC-SHA256 pseudonymized platform author identifier.
   * Same format constraint as platform_post_id.
   */
  @IsString()
  @Length(64, 64)
  @Matches(/^[0-9a-f]{64}$/)
  platform_author_id: string;

  /**
   * Post publication timestamp (platform's own timestamp, not collection time).
   * ISO 8601 UTC. Must be within the last 30 days to prevent
   * historical resubmission attacks.
   */
  @IsISO8601()
  observed_at: string;

  /**
   * Observation type (post, reply, repost, quote, comment, media, thread, poll, live, story, other).
   */
  @IsEnum(ObservationTypeEnum)
  obs_type: ObservationTypeEnum;

  /**
   * BCP-47 language code. Nullable — not available on all platforms.
   */
  @IsOptional()
  @IsString()
  @Length(2, 12)
  language?: string;

  /**
   * DP-noised first 280 characters of post text, or null if
   * process-and-discard policy is in effect at the collector.
   * Server accepts this as opaque text; it never re-processes the excerpt.
   * If present, must not exceed 560 characters (2x limit allows DP-shifted boundaries).
   */
  @IsOptional()
  @IsString()
  @Length(0, 560)
  text_excerpt?: string;

  /**
   * SHA-256 of original post text, as a 64-character lowercase hex string.
   * Used for co-tweet detection (exact text match across authors).
   * Nullable — collector may discard text without hashing.
   */
  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(/^[0-9a-f]{64}$/)
  text_hash?: string;

  /**
   * Character count of original text before processing.
   */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  text_length?: number;

  /**
   * Differential privacy epsilon applied to behavioral features in this observation.
   * NOT NULL constraint enforced at application layer (§9.4 of system design).
   * Must be in range [0.1, 10.0] per NIST SP 800-226.
   * Required field — submissions without dp_epsilon are rejected (DP_EPSILON_MISSING).
   */
  @IsNumber()
  @Min(0.1)
  @Max(10.0)
  dp_epsilon: number;

  // --- Cognitive compression tuple ---

  /**
   * Pseudonymized author identifier (same HMAC as platform_author_id but
   * semantically represents "who is speaking" in the cognitive tuple).
   */
  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(/^[0-9a-f]{64}$/)
  cc_who?: string;

  /**
   * Pseudonymized target entity (cc_about_whom in LLM output schema).
   */
  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(/^[0-9a-f]{64}$/)
  cc_whom?: string;

  /**
   * Cited URL, hashtag, or referenced content ID. Public information; not pseudonymized.
   */
  @IsOptional()
  @IsString()
  @Length(0, 2048)
  cc_citing?: string;

  /**
   * Sentiment label from local extraction.
   */
  @IsOptional()
  @IsEnum(SentimentLabel)
  cc_sentiment?: SentimentLabel;

  // --- Cascade position ---

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  cascade_depth?: number;

  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(/^[0-9a-f]{64}$/)
  cascade_root_id?: string;

  /**
   * Pseudonymized ID of the post this observation replies to.
   * HMAC-SHA256 format: 64-character lowercase hex string.
   * Optional — only present when obs_type = 'reply'.
   */
  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(/^[0-9a-f]{64}$/)
  reply_to_id?: string | null;

  /**
   * Pseudonymized ID of the post this observation reposts.
   * HMAC-SHA256 format: 64-character lowercase hex string.
   * Optional — only present when obs_type = 'repost'.
   */
  @IsOptional()
  @IsString()
  @Length(64, 64)
  @Matches(/^[0-9a-f]{64}$/)
  repost_of_id?: string | null;

  // --- Engagement metrics (public, not pseudonymized) ---

  @IsOptional() @IsInt() @Min(0) likes?: number;
  @IsOptional() @IsInt() @Min(0) reposts?: number;
  @IsOptional() @IsInt() @Min(0) replies?: number;
  @IsOptional() @IsInt() @Min(0) quotes?: number;
  @IsOptional() @IsInt() @Min(0) views?: number;
  @IsOptional() @IsInt() @Min(0) bookmarks?: number;

  // --- Media ---

  @IsOptional() @IsInt() @Min(0) @Max(20) media_count?: number;
  @IsOptional() @IsBoolean() has_url?: boolean;
  @IsOptional() @IsBoolean() has_media?: boolean;

  /**
   * Array of hashtags (public, not pseudonymized). Maximum 100 per observation.
   */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(100)
  hashtags?: string[];

  /**
   * Array of URLs — HMAC-pseudonymized if collector is configured to do so,
   * or raw public URLs. The server stores as received.
   */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(50)
  urls?: string[];

  // --- Steganography triage (performed locally by collector) ---

  @IsOptional() @IsEnum(StegoTriage) stego_flag?: StegoTriage;
  @IsOptional() @IsNumber() @Min(0) @Max(1) stego_score?: number;

  // --- Account metadata (snapshot at collection time, public) ---

  @IsOptional() @IsISO8601() account_creation_date?: string;
  @IsOptional() @IsInt() @Min(0) followers?: number;
  @IsOptional() @IsInt() @Min(0) following?: number;

  /**
   * Posting regularity: entropy of inter-post intervals. DP-noised by collector.
   */
  @IsOptional() @IsNumber() @Min(0) posting_regularity?: number;

  /**
   * Platform-specific fields that do not fit universal columns.
   * Must be a plain JSON object. Max serialized size: 4KB.
   */
  @IsOptional()
  platform_data?: Record<string, unknown>;
}

// dto/request/batch-observation.dto.ts
export class BatchObservationDto {
  /**
   * Batch of observations. Minimum 1, maximum 100 per request.
   */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ObservationItemDto)
  observations: ObservationItemDto[];

  /**
   * Extension version string for selector breakage tracking.
   */
  @IsString()
  @Length(1, 32)
  extension_version: string;

  /**
   * Client-side batch ID for idempotency correlation. UUID format.
   */
  @IsOptional()
  @IsUUID(4)
  batch_id?: string;
}
```

#### Response DTO

```typescript
// dto/response/batch-ingest-result.response.dto.ts
export class ObservationResultDto {
  /** Index within the submitted batch (0-based). */
  index: number;

  /** Outcome of processing this item. */
  status: 'accepted' | 'duplicate' | 'rejected';

  /**
   * Server-assigned observation UUID. Present for 'accepted' and 'duplicate'. Null for 'rejected'.
   */
  observation_id: string | null;

  /**
   * Rejection reason code. Null unless status = 'rejected'.
   * Codes: SCHEMA_INVALID, DP_EPSILON_MISSING, HMAC_FORMAT_INVALID,
   *        OBSERVED_AT_OUT_OF_RANGE, RATE_LIMIT_EXCEEDED, PAYLOAD_TOO_LARGE.
   */
  rejection_code: string | null;
}

export class BatchIngestResultResponseDto {
  results: ObservationResultDto[];
  total: number;
  accepted: number;
  duplicates: number;
  rejected: number;
  /** Server-assigned batch processing ID for distributed trace correlation. */
  processing_id: string;
}
```

**HTTP response**: `202 Accepted` — the record has been queued for downstream processing, not fully processed synchronously.

---

### 3.2 `POST /v1/observations/tier3-signal`

Accepts a Tier 3 aggregated signal payload. Tier 3 collectors do not transmit individual observations; they submit population-level aggregates. The ingestion service writes these to the `events` table with `event_type = 'tier3_aggregate'` and publishes to `ingest.raw` with routing key `{platform}.tier3`.

**Authentication**: `X-API-Key` header (required, Tier 3 collectors)
**Rate limit**: 1 request per 5 minutes per collector (aggregation cadence enforced server-side)

#### Request DTO

```typescript
// dto/request/tier3-signal.dto.ts
export class Tier3SignalDto {
  @IsEnum(PlatformType)
  platform: PlatformType;

  /**
   * Aggregation window start (ISO 8601 UTC). Must be within the last 2 hours.
   */
  @IsISO8601()
  window_start: string;

  /**
   * Aggregation window end (ISO 8601 UTC).
   * window_end - window_start must be between 1 minute and 1 hour.
   */
  @IsISO8601()
  window_end: string;

  /**
   * Number of distinct pseudonymized post IDs observed in the window.
   * Minimum aggregate threshold enforced: k >= 50 per ADR-006 §4 (supplementary aggregation floor, NOT k-anonymity pseudonymization).
   * Below k=50, the aggregate could reconstruct individual activity.
   */
  @IsInt()
  @Min(50)
  @Max(100000)
  post_count: number;

  /**
   * Number of distinct pseudonymized author IDs observed in the window.
   */
  @IsInt()
  @Min(10)
  @Max(50000)
  author_count: number;

  /**
   * Distribution of observation types as fractional shares.
   * Keys: ObservationTypeEnum values. Values: 0.0-1.0. Must sum to 1.0 +/- 0.01.
   */
  @IsObject()
  obs_type_distribution: Partial<Record<ObservationTypeEnum, number>>;

  /**
   * Top hashtags by frequency. Maximum 50 entries.
   */
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(50)
  top_hashtags: string[];

  /**
   * Count of text_hash collisions detected locally in this window (co-tweet signal).
   */
  @IsOptional()
  @IsInt()
  @Min(0)
  co_tweet_count?: number;

  /**
   * Count of URL collisions detected locally in this window (co-link signal).
   */
  @IsOptional()
  @IsInt()
  @Min(0)
  co_link_count?: number;

  /**
   * DP epsilon applied to counts in this aggregate. Required. Must be >= 0.1.
   */
  @IsNumber()
  @Min(0.1)
  @Max(10.0)
  dp_epsilon: number;

  @IsString()
  @Length(1, 32)
  extension_version: string;
}
```

#### Response DTO

```typescript
// dto/response/tier3-ingest-result.response.dto.ts
export class Tier3IngestResultResponseDto {
  status: 'accepted' | 'rejected';
  event_id: string | null;
  rejection_code: string | null;
}
```

**HTTP response**: `202 Accepted`

---

### 3.3 `DELETE /v1/collector/data`

GDPR Article 17 erasure request. Initiates a cascade deletion of all data associated with the authenticated collector.

**Authentication**: `X-API-Key` header (required)
**Rate limit**: 1 request per collector per 24 hours

#### Request DTO

```typescript
// dto/request/deletion-request.dto.ts
export class DeletionRequestDto {
  /**
   * Reason for deletion. Stored in the deletion audit record.
   */
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  reason?: string;

  /**
   * If true, requests immediate hard deletion (no soft-delete hold period).
   * If false (default), soft-delete is applied first; hard-delete follows
   * after any regulatory hold period.
   */
  @IsOptional()
  @IsBoolean()
  immediate?: boolean;

  /**
   * Collector-provided confirmation token (echo of the collector_id UUID)
   * to prevent accidental deletion from a misconfigured client.
   */
  @IsUUID(4)
  confirm_collector_id: string;
}
```

#### Response DTO

```typescript
// dto/response/deletion-result.response.dto.ts
export class DeletionResultResponseDto {
  status: 'soft_deleted' | 'hard_deleted' | 'queued' | 'rejected';
  /** Audit record UUID — retained per legal retention requirements. */
  deletion_audit_id: string;
  /**
   * Estimated completion timestamp for hard-delete cascade.
   * ISO 8601 UTC. Present when status = 'queued'.
   */
  estimated_completion_at?: string;
  /**
   * Number of observations soft-deleted or queued for hard-deletion.
   * Returned for transparency; does not reveal observation content.
   */
  observation_count: number;
}
```

**HTTP response**: `202 Accepted` — cascade runs asynchronously after the initial soft-delete.

---

### 3.4 `GET /health/live` and `GET /health/ready`

Kubernetes probes via `@nestjs/terminus`.

```typescript
// controllers/health.controller.ts
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: DrizzleHealthIndicator,
    private readonly rmq: RabbitMQHealthIndicator,
    private readonly redis: RedisHealthIndicator,
    private readonly disk: DiskHealthIndicator
  ) {}

  /**
   * GET /health/live
   * Liveness probe: is the process alive and not deadlocked?
   * Checks: disk usage below threshold.
   * If this fails, Kubernetes restarts the pod.
   */
  @Get('live')
  @HealthCheck()
  live() {
    return this.health.check([
      () => this.disk.checkStorage('storage', { thresholdPercent: 0.9, path: '/' }),
    ]);
  }

  /**
   * GET /health/ready
   * Readiness probe: is the service ready to accept traffic?
   * Checks: PostgreSQL ping, Redis ping, RabbitMQ ping.
   * If this fails, Kubernetes removes the pod from the load balancer.
   */
  @Get('ready')
  @HealthCheck()
  ready() {
    return this.health.check([
      () => this.db.pingCheck('database', { timeout: 3000 }),
      () => this.redis.pingCheck('redis', { timeout: 1000 }),
      () => this.rmq.pingCheck('rabbitmq', { timeout: 2000 }),
    ]);
  }
}
```

**HTTP response**: `200 OK` (healthy) or `503 Service Unavailable` (unhealthy).

---

## 4. Validation Pipeline

Validation runs synchronously in the HTTP request lifecycle before any database write or queue publish. A batch submission is processed item-by-item; a failure on one item does not block others.

### 4.1 Validation stages (in order)

```
HTTP Request
    |
    v
[Stage 1] Transport validation
    - Content-Type: application/json enforced by Fastify
    - Maximum body size: 1MB (configurable via MAX_BODY_SIZE_BYTES)
    - Reject: 413 if body exceeds limit
    |
    v
[Stage 2] Authentication (ApiKeyGuard)
    - X-API-Key header present? No -> 401
    - SHA-256(api_key) lookup in Redis cache (60s TTL) then PostgreSQL collectors table
    - Key not found or revoked -> 401
    - Collector account active? No -> 403
    - Rate limit check (CollectorRateLimiter) -> 429 if exceeded
    - Attach CollectorMetaDto to request (collector_id, tier, trust_score)
    |
    v
[Stage 3] Schema validation (NestJS ValidationPipe + class-validator)
    - BatchObservationDto validated; each ObservationItemDto validated individually
    - class-validator decorators applied (IsEnum, IsString, Length, Matches, etc.)
    - Batch-level field failures: 400 with RFC 9457 problem detail
    - Item-level field failures: item marked rejected, remainder continues
    |
    v
[Stage 4] Field semantic validation (ObservationValidator)
    Per item:

    4a. HMAC format check
        - platform_post_id, platform_author_id, cc_who, cc_whom, cascade_root_id
          must match /^[0-9a-f]{64}$/ (enforced by class-validator @Matches at Stage 3;
          ObservationValidator confirms semantic consistency — e.g., cc_who must equal
          platform_author_id unless the cognitive tuple explicitly represents a different actor)
        - Rejection code: HMAC_FORMAT_INVALID

    4b. dp_epsilon NOT NULL
        - Every ObservationItemDto MUST include dp_epsilon > 0
        - This is the privacy invariant (§9.4 of system design)
        - Rejection code: DP_EPSILON_MISSING
        - CI privacy invariant test asserts this path is exercised

    4c. observed_at range check
        - observed_at must be within the last 30 days
        - Observations in the future (> 5 minutes ahead of server clock) are rejected
        - Rejection code: OBSERVED_AT_OUT_OF_RANGE

    4d. Tier 3 aggregate threshold (tier3-signal endpoint only)
        - post_count >= 50 (minimum aggregate threshold, k≥50 per ADR-006 §4; this is a supplementary aggregation floor, NOT k-anonymity pseudonymization)
        - author_count >= 10
        - obs_type_distribution values sum to 1.0 +/- 0.01
        - Rejection code: AGGREGATE_BELOW_THRESHOLD

    4e. platform_data size check
        - Serialized platform_data must not exceed 4096 bytes
        - Rejection code: PAYLOAD_TOO_LARGE
    |
    v
[Stage 5] Deduplication check (ObservationDedupChecker)
    - Compute content hash: SHA-256(platform + ':' + platform_post_id)
      This is the dedup key. Deterministic across collectors for the same post.
    - Check Redis SET dedup:{content_hash} (24-hour TTL, fast path)
    - If cache miss: query events table for existing payload_hash match
    - If duplicate found:
        - Record event with deduplicated=true
        - Increment observations.collector_count, update last_seen_at
        - Mark item as 'duplicate' in result
        - Still publish to ingest.raw (for collector overlap tracking)
        - Do NOT publish to ingest.valid
    - If not duplicate:
        - Set dedup:{content_hash} in Redis (24-hour TTL)
        - Continue to persist stage
    |
    v
[Stage 6] Persist + Publish (ObservationIngestion)
    - INSERT into events (append-only, every item that passed Stage 4)
    - UPSERT into observations (deduplicated canonical record, only new items)
    - Publish to ingest.raw
    - If not duplicate: publish to ingest.valid
```

### 4.2 Rejection vs. warning

| Condition                                                 | Treatment                                                                                     |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Missing dp_epsilon                                        | **Reject** (GDPR privacy invariant — hard failure, item refused)                              |
| HMAC format mismatch                                      | **Reject** (data integrity cannot be verified)                                                |
| observed_at out of range                                  | **Reject** (staleness or future timestamp attack)                                             |
| Tier 3 aggregate below minimum aggregate threshold (k<50) | **Reject** (minimum aggregate threshold violation per ADR-006 §4)                             |
| platform_data > 4KB                                       | **Reject** (resource protection)                                                              |
| Missing optional fields (text_hash, hashtags, etc.)       | **Accept** (nullable fields; downstream handles absence)                                      |
| stego_flag = 'suspicious' from collector                  | **Accept with warning** (logged; downstream stego worker re-checks)                           |
| Engagement counts = 0                                     | **Accept** (zero-engagement is valid)                                                         |
| cc_sentiment = 'unknown'                                  | **Accept** (unknown is a valid enum value)                                                    |
| text_excerpt present but text_hash absent                 | **Accept** (no enforcement relationship; both optional)                                       |
| Duplicate content hash                                    | **Accept as duplicate** (not a rejection; counted separately)                                 |
| Schema validation failure (class-validator)               | **Reject entire batch** if batch-level field fails; **reject item** if item-level field fails |

---

## 5. RabbitMQ Publishing

### 5.1 Exchange and queue topology (Ingestion Service scope)

The Ingestion Service publishes to two exchanges. It does not bind or consume from any queue — consumption is the responsibility of downstream workers in `apps/worker`.

```
Exchanges (both topic type, durable=true):

  ingest.raw
      Receives: every submission that passes Stage 4 validation (including duplicates)
      Routing key: {platform}.{tier}
      Examples: x_twitter.tier2, reddit.tier3, bluesky.tier2
      Downstream consumer queue: q.validate (ValidationConsumer in apps/worker)

  ingest.valid
      Receives: observations that passed dedup check (new, not duplicate)
      Routing key: {platform}.tier2
      Note: tier3 aggregates never reach ingest.valid
      Downstream consumer queues: q.dedup (DeduplicationConsumer),
                                   q.trust_score (TrustScoringConsumer)
```

### 5.2 `ingest.raw` message schema

Published for every item that passes Stage 4 (before dedup check result). Includes duplicates.

```typescript
// libs/queues/src/schemas/ingest-raw.message.ts

/**
 * Message published to ingest.raw exchange.
 * Routing key: {platform}.{tier}
 * Examples: "x_twitter.tier2", "reddit.tier3"
 */
export interface IngestRawMessage {
  /** Server-generated UUID for this submission event. Matches events.event_id. */
  event_id: string;

  /** UUID of the authenticated collector. Matches collectors.collector_id. */
  collector_id: string;

  /** Tier of this submission. Determines downstream processing path. */
  tier: 'tier2' | 'tier3';

  /** Platform (matches PlatformType enum). */
  platform: PlatformType;

  /**
   * The validated observation payload.
   * For tier2: full ObservationItemDto.
   * For tier3: Tier3SignalDto.
   */
  observation: ObservationItemDto | Tier3SignalDto;

  /** ISO 8601 UTC timestamp when the server received this submission. */
  received_at: string;

  /** Extension version from the batch-level field. */
  extension_version: string;

  /**
   * Content hash computed server-side: SHA-256(platform + ':' + platform_post_id).
   * Used downstream for dedup tracking and collector overlap counting.
   */
  content_hash: string;

  /**
   * Whether this item is a known duplicate (content hash already in events table).
   * If true, downstream validation worker increments collector_overlap only.
   * If false, full processing pipeline runs.
   */
  is_duplicate: boolean;

  /** Collector trust score at time of submission (0.0-1.0). */
  collector_trust_score: number;
}
```

### 5.3 `ingest.valid` message schema

Published only for non-duplicate observations that have been written to the `observations` table.

```typescript
// libs/queues/src/schemas/ingest-valid.message.ts

/**
 * Message published to ingest.valid exchange.
 * Routing key: {platform}.tier2
 * Only tier2 individual observations reach this exchange.
 * Tier3 aggregates are handled entirely within ingest.raw consumers.
 */
export interface IngestValidMessage {
  /** UUID assigned by server and written to observations.observation_id. */
  observation_id: string;

  /** UUID of the submission event (matches events.event_id). */
  event_id: string;

  /** UUID of the collector who first submitted this observation. */
  collector_id: string;

  /** Platform (matches PlatformType enum). */
  platform: PlatformType;

  /**
   * The full validated observation as stored.
   * Downstream workers derive all features from this payload.
   * They do not re-query PostgreSQL for the source data unless performing an update.
   */
  observation: StoredObservationDto;

  /** ISO 8601 UTC. Server receipt time. */
  received_at: string;

  /** Whether this is the first time this platform_post_id has been seen. Always true here. */
  is_first_seen: boolean;

  /** dp_epsilon from the submission. Carried forward for downstream DP-aware processing. */
  dp_epsilon: number;

  /**
   * Analysis stages to run on this observation.
   * Populated from a configuration map based on platform and observation type.
   * Downstream workers filter by their own stage name.
   * Values: graph_edges, url_resolution, temporal, cognitive, clip, stego, ml_score, llm
   */
  analysis_stages: string[];
}

/**
 * The observation as written to the database.
 * Mirrors the observations table schema, typed for TypeScript consumers.
 */
export interface StoredObservationDto {
  observation_id: string;
  platform: PlatformType;
  platform_post_id: string;
  platform_author_id: string;
  observed_at: string;
  first_seen_at: string;
  obs_type: ObservationTypeEnum;
  language?: string;
  text_excerpt?: string;
  text_hash?: string;
  text_length?: number;
  cc_who?: string;
  cc_whom?: string;
  cc_citing?: string;
  cc_sentiment?: SentimentLabel;
  cascade_depth: number;
  cascade_root_id: string | null;
  likes?: number;
  reposts?: number;
  replies?: number;
  quotes?: number;
  views?: number;
  bookmarks?: number;
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  hashtags: string[];
  urls: string[];
  stego_flag: StegoTriage;
  stego_score?: number;
  collector_count: number;
  first_collector_id: string;
  dp_epsilon: number;
  platform_data: Record<string, unknown>;
}
```

### 5.4 Publisher implementation

```typescript
// publishers/observation.publisher.ts

@Injectable()
export class ObservationPublisher {
  constructor(
    @Inject(RABBITMQ_CONNECTION)
    private readonly amqpConnection: AmqpConnection
  ) {}

  async publishToIngestRaw(message: IngestRawMessage): Promise<void> {
    const routingKey = `${message.platform}.${message.tier}`;
    await this.amqpConnection.publish(
      EXCHANGE.INGEST_RAW, // 'ingest.raw'
      routingKey,
      message,
      { persistent: true } // durable message
    );
  }

  async publishToIngestValid(message: IngestValidMessage): Promise<void> {
    const routingKey = `${message.platform}.tier2`;
    await this.amqpConnection.publish(
      EXCHANGE.INGEST_VALID, // 'ingest.valid'
      routingKey,
      message,
      { persistent: true }
    );
  }
}
```

### 5.5 Publisher confirmation

`RabbitmqService.publishToExchange()` serialises the message to JSON, calls `channel.publish()` with `persistent: true`, and awaits a drain event if the channel's write buffer is full. If the broker is unavailable (channel null or connection state not `connected`), `publishToExchange()` throws, and the outbox fallback path activates (see §9.1).

---

## 6. TimescaleDB Write Pattern

### 6.1 Drizzle schema definitions

```typescript
// infrastructure/database/schema/events.schema.ts
// Mirrors §3.4 of 009-cross-platform-data-schema.md

import {
  pgTable,
  uuid,
  timestamptz,
  text,
  boolean,
  integer,
  smallint,
  jsonb,
  index,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const events = pgTable(
  'events',
  {
    event_id: uuid('event_id').defaultRandom().notNull(),
    received_at: timestamptz('received_at')
      .notNull()
      .default(sql`now()`),
    collector_id: uuid('collector_id').notNull(),
    platform: text('platform').notNull(),
    platform_post_id: text('platform_post_id').notNull(),
    event_type: text('event_type').notNull(),
    payload_hash: text('payload_hash').notNull(), // hex-encoded SHA-256
    payload_size: integer('payload_size').notNull(),
    deduplicated: boolean('deduplicated').notNull().default(false),
    observation_id: uuid('observation_id'),
    processing_ms: integer('processing_ms'),
    collector_overlap: smallint('collector_overlap').default(0),
    raw_payload: jsonb('raw_payload'), // NULLed after 72h per data minimization
  },
  (table) => ({
    // Primary key includes received_at for TimescaleDB hypertable compatibility
    pk: primaryKey({ columns: [table.event_id, table.received_at] }),
    collectorIdx: index('idx_events_collector').on(table.collector_id, table.received_at),
    payloadHashIdx: index('idx_events_payload_hash').using('hash').on(table.payload_hash),
  })
);

// TimescaleDB hypertable creation is expressed as raw SQL in the Drizzle migration:
// SELECT create_hypertable('events', by_range('received_at', INTERVAL '1 day'));
```

```typescript
// infrastructure/database/schema/observations.schema.ts
// Mirrors §3.5 of 009-cross-platform-data-schema.md
// Key addition: dp_epsilon column (privacy invariant from §9.4 of system design)

import {
  pgTable,
  uuid,
  timestamptz,
  text,
  boolean,
  integer,
  smallint,
  real,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const observations = pgTable(
  'observations',
  {
    observation_id: uuid('observation_id').defaultRandom().notNull(),
    created_at: timestamptz('created_at')
      .notNull()
      .default(sql`now()`),
    updated_at: timestamptz('updated_at')
      .notNull()
      .default(sql`now()`),
    platform: text('platform').notNull(),
    platform_post_id: text('platform_post_id').notNull(),
    platform_author_id: text('platform_author_id').notNull(),
    observed_at: timestamptz('observed_at').notNull(),
    first_seen_at: timestamptz('first_seen_at').notNull(),
    last_seen_at: timestamptz('last_seen_at').notNull(),
    obs_type: text('obs_type').notNull(),
    language: text('language'),
    text_excerpt: text('text_excerpt'),
    text_hash: text('text_hash'),
    text_length: integer('text_length'),

    /**
     * Privacy invariant: dp_epsilon is NOT NULL.
     * Every observation stored must record what DP epsilon was applied.
     * Enforced at class-validator (ObservationItemDto) and at Drizzle schema level.
     * CI test asserts: SELECT COUNT(*) FROM observations WHERE dp_epsilon IS NULL = 0
     */
    dp_epsilon: real('dp_epsilon').notNull(),

    cc_who: text('cc_who'),
    cc_whom: text('cc_whom'),
    cc_citing: text('cc_citing'),
    cc_sentiment: text('cc_sentiment').default('unknown'),
    cascade_depth: smallint('cascade_depth').default(0),
    cascade_root_id: text('cascade_root_id'),
    reply_to_id: uuid('reply_to_id'),
    repost_of_id: uuid('repost_of_id'),
    likes: integer('likes'),
    reposts: integer('reposts'),
    replies: integer('replies'),
    quotes: integer('quotes'),
    views: integer('views'),
    bookmarks: integer('bookmarks'),
    media_count: smallint('media_count').default(0),
    has_url: boolean('has_url').default(false),
    has_media: boolean('has_media').default(false),
    hashtags: text('hashtags').array(),
    urls: text('urls').array(),
    stego_flag: text('stego_flag').default('not_checked'),
    stego_score: real('stego_score'),
    stego_checked_at: timestamptz('stego_checked_at'),
    collector_count: smallint('collector_count').default(1),
    first_collector_id: uuid('first_collector_id').notNull(),
    deleted_at: timestamptz('deleted_at'),
    deletion_reason: text('deletion_reason'),
    platform_data: jsonb('platform_data').default(sql`'{}'`),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.observation_id, table.observed_at] }),
    platformPostUq: uniqueIndex('uq_observations_platform_post').on(
      table.platform,
      table.platform_post_id
    ),
    platformAuthorIdx: index('idx_obs_platform_author').on(
      table.platform,
      table.platform_author_id,
      table.observed_at
    ),
    textHashIdx: index('idx_obs_text_hash').using('hash').on(table.text_hash),
  })
);
```

### 6.2 UPSERT pattern

New observations use `INSERT ... ON CONFLICT DO NOTHING`. If a race condition produces a duplicate between the dedup check and the insert, the conflict is silently ignored and the existing row wins. Duplicate submissions increment `collector_count` and update `last_seen_at` via a separate `UPDATE`.

```typescript
// repositories/observation.repository.ts

@Injectable()
export class ObservationRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION)
    private readonly db: DrizzleDb
  ) {}

  /**
   * Insert a new observation. Returns the inserted row.
   * ON CONFLICT DO NOTHING is a safety net for race conditions;
   * the dedup checker should have caught true duplicates before this point.
   */
  async insert(data: NewObservation): Promise<Observation | null> {
    const [row] = await this.db
      .insert(observations)
      .values(data)
      .onConflictDoNothing({
        target: [observations.platform, observations.platform_post_id],
      })
      .returning();
    return row ?? null;
  }

  /**
   * Increment collector_count and update last_seen_at for a duplicate submission.
   */
  async incrementCollectorOverlap(platform: PlatformType, platformPostId: string): Promise<void> {
    await this.db
      .update(observations)
      .set({
        collector_count: sql`${observations.collector_count} + 1`,
        last_seen_at: sql`now()`,
        updated_at: sql`now()`,
      })
      .where(
        and(eq(observations.platform, platform), eq(observations.platform_post_id, platformPostId))
      );
  }
}
```

### 6.3 TimescaleDB configuration (migration SQL)

Expressed as raw SQL in Drizzle migration files per ADR-001 (Drizzle): TimescaleDB DDL must always be raw SQL regardless of ORM.

```sql
-- Migration: 0001_create_hypertables.sql

-- events: 1-day chunks (high write volume, append-only)
SELECT create_hypertable('events', by_range('received_at', INTERVAL '1 day'));

-- Compress events chunks older than 2 days (2x chunk interval per §13.4 rule:
-- never set compress_after < 2x chunk interval to avoid compressing active chunks)
ALTER TABLE events SET (
  timescaledb.compress,
  timescaledb.compress_segmentby = 'platform',
  timescaledb.compress_orderby = 'received_at DESC'
);
SELECT add_compression_policy('events', INTERVAL '2 days');

-- Null out raw_payload after 72 hours (data minimization per §9.3 of system design)
-- Rows are retained for event metadata; only the JSONB column is nulled.
-- Implementation: TimescaleDB scheduled job or application-level cron.
SELECT add_job('null_raw_payloads', '1 hour',
  config => '{"table": "events", "column": "raw_payload", "after": "72 hours"}'::jsonb
);

-- observations: 7-day chunks (lower write volume, richer analytical queries)
SELECT create_hypertable('observations', by_range('observed_at', INTERVAL '7 days'));

-- Compress observation chunks older than 14 days (2x chunk interval)
ALTER TABLE observations SET (
  timescaledb.compress,
  timescaledb.compress_segmentby = 'platform',
  timescaledb.compress_orderby = 'observed_at DESC'
);
SELECT add_compression_policy('observations', INTERVAL '14 days');
```

**Critical rule**: Never insert into compressed chunks. The `compress_after` window is set to 2x the chunk interval. The write path always targets the current (uncompressed) chunk. Old chunks compress automatically via the policy job.

### 6.4 `dp_epsilon NOT NULL` constraint

Per §9.4 of the system design, the constraint is enforced at three layers:

1. **DTO layer**: `ObservationItemDto` has `@IsNumber() @Min(0.1)` on `dp_epsilon` — missing or zero values fail class-validator before reaching the database.
2. **Schema layer**: The Drizzle schema marks `dp_epsilon` as `.notNull()` — any accidental bypass of class-validator hits a database NOT NULL constraint.
3. **CI layer**: A privacy invariant test runs `SELECT COUNT(*) FROM observations WHERE dp_epsilon IS NULL` after every integration test suite and asserts the result is 0.

---

## 7. Collector Authentication

### 7.1 API key structure

API keys are 32-byte random values encoded as 64-character lowercase hex strings. They are shown to the user exactly once at creation. Only the SHA-256 hash is stored in the database.

```
Key format:   <64 hex chars>
Example:      a3f1c2d4e5b6a7f8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2

Storage:      collectors.api_key_hash = SHA-256(raw_key) stored as hex string
              (SHA-256, not bcrypt: API keys are 256-bit random tokens, not passwords.
               High-entropy random tokens do not benefit from bcrypt's cost factor.
               SHA-256 is appropriate per OWASP API Security Cheat Sheet.)

Lookup:       ApiKeyResolver computes SHA-256(incoming_key), queries
              collectors WHERE api_key_hash = $1 AND active = true AND deleted_at IS NULL
```

**Cache layer**: After first lookup, the resolved `CollectorMetaDto` (collector_id, tier, trust_score, rate_limit_config) is cached in Redis under `apikey:{hash}` with a 60-second TTL. Revocations propagate within 60 seconds when the cache entry expires.

### 7.2 Rate limiting

Two complementary limits are enforced per collector via Redis sorted-set sliding windows:

```typescript
// rate-limiter/collector-rate-limiter.ts

export interface RateLimitConfig {
  perMinute: number; // Requests per minute (sliding window)
  perDayObservations: number; // Total observations per day (rolling 24h); -1 = unlimited
}

const TIER_LIMITS: Record<CollectorTier, RateLimitConfig> = {
  free: { perMinute: 60, perDayObservations: 1_000 },
  pro: { perMinute: 600, perDayObservations: 50_000 },
  analyst: { perMinute: 3_000, perDayObservations: 500_000 },
  enterprise: { perMinute: 60_000, perDayObservations: -1 },
};
```

Rate limit violations return HTTP `429 Too Many Requests` with a `Retry-After` header set to the number of seconds until the window resets.

### 7.3 Collector account creation flow

Account creation is handled by `AuthModule` (outside Ingestion Service scope):

```
1. User registers on dashboard (email + password)
   -> AuthService creates collector record in collectors table
   -> trust_tier = 'unverified', trust_score = 0.5

2. 32-byte CSPRNG key generated: Node.js crypto.randomBytes(32).toString('hex')
   -> SHA-256(key) stored in collectors.api_key_hash
   -> Raw key shown once in dashboard UI, never stored again

3. User copies key into browser extension settings
   -> Extension stores key in local storage (never sent to Dissipate platform)
   -> Key used in X-API-Key header on every sync request

4. Key is bound to the collector record (one key per collector)
   -> Upgrade (Pro/Analyst/Enterprise): same record, tier column updated
   -> Key rotation: new key generated, old key has 24-hour grace period

5. First use binds the key to a device_fingerprint
   -> Subsequent requests from different fingerprints trigger a suspicious_device alert
   -> Auto-suspension if key seen from >3 distinct device fingerprints within 1 hour
```

---

## 8. GDPR Deletion Flow

### 8.1 What cascade deletion covers

When `DELETE /v1/collector/data` is processed, the cascade targets every table containing data attributable to the requesting collector, per §6.9 and §9.10 of the system design.

| Table                | Deletion mechanism                                                                   | Condition                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `observations`       | Soft-delete then hard-delete                                                         | Hard-delete only where `first_collector_id = collector_id AND collector_count = 1`. If `collector_count > 1`, decrement count (other collectors also submitted this item). |
| `events`             | Hard-delete rows where `collector_id = collector_id`                                 | `collector_id` replaced with tombstone marker `00000000-0000-0000-0000-000000000000`; `raw_payload` set NULL. Event metadata row is retained for audit trail continuity.   |
| `embeddings`         | CASCADE DELETE on `observation_id`                                                   | Only for observations being fully deleted (single-collector). pgvector HNSW index updates automatically on row deletion.                                                   |
| `media_fingerprints` | CASCADE DELETE on `observation_id`                                                   | Same condition as embeddings.                                                                                                                                              |
| `edges`              | Hard-delete WHERE `source_id IN (deleted_obs_ids) OR target_id IN (deleted_obs_ids)` | Removes coordination graph edges referencing deleted observations.                                                                                                         |
| `accounts`           | Hard-delete WHERE `observation_count = 0` AFTER edge deletion                        | Only if no remaining observations reference the account pseudonym.                                                                                                         |
| `collectors`         | Soft-delete (`deleted_at = now()`), deactivate key                                   | Record retained for audit; `api_key_hash` set to null after 24-hour grace period.                                                                                          |
| Redis                | `DEL apikey:{hash}`, `DEL ratelimit:*:{collector_id}`                                | Immediate cache eviction.                                                                                                                                                  |
| RabbitMQ DLQs        | Purge messages WHERE `collector_id = {id}`                                           | Via RabbitMQ management API on `q.quarantine`. Requires management plugin enabled.                                                                                         |

### 8.2 Regulatory hold check

Before executing any hard-delete, `DeletionCascadeExecutor` checks the `collectors` table for a `regulatory_hold` flag. If set (applied by platform operators under a legal retention obligation):

1. Soft-delete proceeds immediately.
2. Hard-delete is deferred until the hold is released by an operator.
3. The deletion request status is returned as `'queued'`.
4. An audit event is recorded with `hold_reason` and the operator who set the hold.

### 8.3 Campaign supersession on deletion

When an observation that contributed to a campaign is hard-deleted:

1. The observation is removed from the campaign's member list.
2. `campaigns.observation_count` is decremented.
3. The campaign's `coordination_score` is flagged for recomputation by the next scheduled batch analysis (not recomputed synchronously).
4. A supersession event is recorded in the `events` table: `event_type = 'campaign_deletion_impact'` with the campaign ID and the count of deleted observations.
5. Campaigns retain their aggregated statistics (counts, scores, narrative summaries) even after deletions. The analytical value of detecting a campaign is not voided by a subset deletion.

### 8.4 Deletion event published to RabbitMQ

```typescript
// libs/queues/src/schemas/deletion-event.message.ts

export interface DeletionEventMessage {
  deletion_audit_id: string; // UUID of the deletion_audits record
  collector_id: string; // UUID of the deleted collector
  requested_at: string; // ISO 8601 UTC
  deleted_observation_ids: string[]; // UUIDs of hard-deleted observations
  deleted_event_count: number;
  affected_campaign_ids: string[]; // Campaigns that lost observations
  deletion_reason: string;
  immediate: boolean;
}

// Exchange: ingest.raw (reused for system events)
// Routing key: system.gdpr_deletion
```

Downstream workers (Analysis Pipeline) subscribe to `system.gdpr_deletion` to invalidate cached scores and trigger campaign recomputation.

### 8.5 Deletion audit record

The deletion audit record is retained permanently (not subject to any retention policy). Schema:

```typescript
// infrastructure/database/schema/deletion-audits.schema.ts

export const deletionAudits = pgTable('deletion_audits', {
  deletion_audit_id: uuid('deletion_audit_id').defaultRandom().primaryKey(),
  requested_at: timestamptz('requested_at')
    .notNull()
    .default(sql`now()`),
  completed_at: timestamptz('completed_at'),
  collector_id: uuid('collector_id').notNull(), // retained even after collector hard-delete
  reason: text('reason'),
  immediate: boolean('immediate').notNull().default(false),
  regulatory_hold: boolean('regulatory_hold').notNull().default(false),
  observations_soft_deleted: integer('observations_soft_deleted').notNull().default(0),
  observations_hard_deleted: integer('observations_hard_deleted').notNull().default(0),
  events_tombstoned: integer('events_tombstoned').notNull().default(0),
  affected_campaigns: text('affected_campaigns')
    .array()
    .default(sql`'{}'`),
  status: text('status').notNull().default('pending'), // pending | soft_deleted | completed | held
  operator_notes: text('operator_notes'),
});
```

---

## 9. Error Handling & Resilience

### 9.1 RabbitMQ unavailability — transactional outbox pattern

When `ObservationPublisher.publishToIngestRaw()` throws (broker unavailable, connection dropped, publisher confirm timeout), the Ingestion Service falls back to the **transactional outbox pattern**:

1. The observation is written to `observations` and `events` as normal — the database write is never skipped.
2. A row is written to an `outbox` table in the same database transaction:

```typescript
// infrastructure/database/schema/outbox.schema.ts
export const outbox = pgTable('outbox', {
  outbox_id: uuid('outbox_id').defaultRandom().primaryKey(),
  created_at: timestamptz('created_at')
    .notNull()
    .default(sql`now()`),
  exchange: text('exchange').notNull(),
  routing_key: text('routing_key').notNull(),
  payload: jsonb('payload').notNull(),
  published_at: timestamptz('published_at'), // null = not yet published
  attempts: integer('attempts').notNull().default(0),
  last_error: text('last_error'),
});
```

3. A scheduled background process (`OutboxPublisher`, polling every 5 seconds) queries `outbox WHERE published_at IS NULL AND attempts < 5` and retries publishing. On success it sets `published_at = now()`. After 5 failed attempts, it logs a critical alert and leaves the row for manual intervention.
4. Rows where `published_at IS NOT NULL` are pruned after 24 hours.

**The outbox write is atomic with the observation write** (same database transaction). If the observation INSERT fails, the outbox row is also rolled back. On the happy path (broker available), the outbox row is never written.

```
BEGIN TRANSACTION
  INSERT INTO events ...
  INSERT INTO observations ... ON CONFLICT DO NOTHING
  INSERT INTO outbox ...       -- only if broker publish failed or circuit breaker is open
COMMIT
```

### 9.2 TimescaleDB write failure handling

| Failure                                                                   | Treatment                                                                                                                                                                                |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection lost (transient)                                               | Drizzle connection pool retries up to 3 times with 500ms backoff. After 3 failures, HTTP request returns `503 Service Unavailable` with `Retry-After: 5`.                                |
| Unique constraint violation on `observations` (race condition dedup miss) | `ON CONFLICT DO NOTHING` absorbs silently. Observation treated as duplicate. No error returned to caller.                                                                                |
| NOT NULL constraint violation on `dp_epsilon`                             | Logged as a critical invariant violation. Returns `500 Internal Server Error` with a trace code. Triggers a PagerDuty alert. (Should never occur if class-validator is correctly wired.) |
| Disk full / tablespace exhaustion                                         | Returns `503` immediately. Triggers Prometheus alert `pg_disk_full`. Kubernetes liveness probe fails (disk threshold), causing pod restart.                                              |

### 9.3 Idempotency on retry

Clients that retry a failed request should include an `Idempotency-Key` header (UUID). The Ingestion Service stores idempotency results in Redis:

```
Key:   idempotency:{sha256(X-API-Key)}:{Idempotency-Key}
Value: JSON-serialized {processing_id, results_summary}
TTL:   86400 seconds (24 hours)
```

If a request arrives with a known idempotency key, the cached result is returned immediately without re-processing. This prevents double-counting if the client retries after a timeout where the server actually succeeded.

If no `Idempotency-Key` is provided, the deduplication check (Stage 5) still catches content-level duplicates — re-submitted items are marked as duplicates rather than inserted twice.

### 9.4 Circuit breaker for RabbitMQ

A circuit breaker wraps the `ObservationPublisher`:

| State                | Condition                                 | Behavior                                            |
| -------------------- | ----------------------------------------- | --------------------------------------------------- |
| Closed (normal)      | Fewer than 5 failures in 30-second window | Publish directly to broker                          |
| Open (broker down)   | 5+ consecutive failures                   | Skip broker call; write to outbox immediately       |
| Half-open (recovery) | After 30 seconds in Open state            | Allow 1 probe publish; if success, return to Closed |

Implemented using `opossum` (Node.js circuit breaker library) wrapped around `AmqpConnection.publish()`. Configuration exposed via `CIRCUIT_BREAKER_*` environment variables (see §10).

---

## 10. Configuration

All configuration is loaded via `@nestjs/config` with Zod validation at startup. Invalid configuration prevents the process from starting.

### 10.1 Environment variables

```bash
# --- Database ---
DATABASE_URL                     # PostgreSQL connection string (SECRET)
                                 # Format: postgresql://user:password@host:5432/dissipate
DATABASE_POOL_MIN=2
DATABASE_POOL_MAX=20
DATABASE_CONNECT_TIMEOUT_MS=5000

# --- RabbitMQ ---
RABBITMQ_URL                     # AMQP connection URL (SECRET)
                                 # Format: amqp://user:password@host:5672/vhost

# --- Redis ---
REDIS_URL                        # Redis connection URL (SECRET)
                                 # Format: redis://:password@host:6379
REDIS_TTL_API_KEY_CACHE_S=60     # API key cache TTL in seconds
REDIS_TTL_DEDUP_CACHE_S=86400   # Content hash dedup cache TTL (24h)
REDIS_TTL_IDEMPOTENCY_S=86400   # Idempotency key TTL (24h)

# --- Ingestion limits ---
MAX_BATCH_SIZE=100               # Maximum observations per batch request
MAX_BODY_SIZE_BYTES=1048576      # 1MB maximum request body
MAX_OBSERVED_AT_AGE_DAYS=30      # Reject observations older than this
MAX_OBSERVED_AT_FUTURE_MINUTES=5 # Reject observations this far in the future
DP_EPSILON_MIN=0.1               # Minimum accepted dp_epsilon
DP_EPSILON_MAX=10.0              # Maximum accepted dp_epsilon
TIER3_MIN_POST_COUNT=50          # Minimum aggregate threshold (k≥50) for Tier 3 aggregates
TIER3_MIN_AUTHOR_COUNT=10        # Minimum author count for Tier 3 aggregates

# --- Rate limiting (per-tier overrides; defaults match §7.2 table) ---
RATE_LIMIT_FREE_PER_MINUTE=60
RATE_LIMIT_FREE_PER_DAY=1000
RATE_LIMIT_PRO_PER_MINUTE=600
RATE_LIMIT_PRO_PER_DAY=50000
RATE_LIMIT_ANALYST_PER_MINUTE=3000
RATE_LIMIT_ANALYST_PER_DAY=500000

# --- Outbox ---
OUTBOX_POLL_INTERVAL_MS=5000     # How often OutboxPublisher polls
OUTBOX_MAX_ATTEMPTS=5            # Maximum retries before alerting
OUTBOX_PRUNE_AFTER_HOURS=24      # Hours to retain published outbox rows

# --- Circuit breaker ---
CIRCUIT_BREAKER_FAILURE_THRESHOLD=5    # Failures in window before opening
CIRCUIT_BREAKER_WINDOW_MS=30000        # Window duration in milliseconds
CIRCUIT_BREAKER_RESET_TIMEOUT_MS=30000 # Time before attempting half-open probe

# --- Health check thresholds ---
HEALTH_DB_TIMEOUT_MS=3000        # Database ping timeout for readiness probe
HEALTH_REDIS_TIMEOUT_MS=1000     # Redis ping timeout for readiness probe
HEALTH_RMQ_TIMEOUT_MS=2000       # RabbitMQ ping timeout for readiness probe
HEALTH_DISK_THRESHOLD=0.9        # Disk usage fraction that fails liveness probe

# --- Observability ---
LOG_LEVEL=info                   # debug | info | warn | error
OTEL_EXPORTER_OTLP_ENDPOINT      # OpenTelemetry collector endpoint (optional)
SERVICE_NAME=ingestion-api

# --- Security ---
NODE_ENV=production              # production | development | test
                                 # Controls debugInformation in RFC 9457 error responses
TRUSTED_PROXIES=1                # Number of reverse proxy hops to trust for IP extraction
```

### 10.2 Secrets (never in source control or environment variable inventories)

The following values must be mounted as files from Kubernetes Secrets or injected by a secrets manager (HashiCorp Vault, AWS Secrets Manager). They must not appear in `.env` files:

| Secret         | Description                | Rotation schedule |
| -------------- | -------------------------- | ----------------- |
| `DATABASE_URL` | Includes database password | Quarterly         |
| `RABBITMQ_URL` | Includes broker password   | Quarterly         |
| `REDIS_URL`    | Includes Redis auth token  | Quarterly         |

The CI test `npm run test:config:key-not-in-env` asserts that no known secret pattern appears in environment variable listings (per §9.9 of system design).

### 10.3 Zod validation schema (startup enforcement)

```typescript
// config/ingestion-config.schema.ts
import { z } from 'zod';

export const ingestionConfigSchema = z.object({
  DATABASE_URL: z.string().url().startsWith('postgresql://'),
  RABBITMQ_URL: z.string().url().startsWith('amqp://'),
  REDIS_URL: z.string().url(),
  MAX_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(100),
  MAX_BODY_SIZE_BYTES: z.coerce.number().int().min(1024).max(10485760).default(1048576),
  MAX_OBSERVED_AT_AGE_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  DP_EPSILON_MIN: z.coerce.number().min(0.01).max(1.0).default(0.1),
  DP_EPSILON_MAX: z.coerce.number().min(1.0).max(100.0).default(10.0),
  TIER3_MIN_POST_COUNT: z.coerce.number().int().min(10).default(50),
  NODE_ENV: z.enum(['production', 'development', 'test']),
});
```

If any required field is missing or fails validation, the process exits with a non-zero code before accepting any HTTP traffic.

---

## 11. Testing Approach

### 11.1 Unit tests (`tests/unit/`)

Unit tests mock all external dependencies (database, Redis, RabbitMQ). Timeout: 5 seconds.

| Class under test          | What is tested                                                                                                                                                                                      | Mocked                                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `ObservationValidator`    | Each validation rule individually: HMAC format, dp_epsilon NOT NULL, observed_at range, Tier 3 thresholds, platform_data size. Happy path for each valid value. Boundary values at min/max.         | Nothing (pure logic)                                                                                        |
| `ObservationDedupChecker` | Cache hit → duplicate. Cache miss, DB hit → duplicate. Cache miss, DB miss → new. Race condition (cache miss but DB has record).                                                                    | Redis client, EventRepository                                                                               |
| `CollectorRateLimiter`    | Under limit, at limit, over limit, per-minute window, per-day window, enterprise unlimited.                                                                                                         | Redis client                                                                                                |
| `ApiKeyResolver`          | Key found in Redis cache. Cache miss, found in DB. Key not found. Revoked key. Inactive collector.                                                                                                  | Redis, DrizzleDb                                                                                            |
| `ObservationPublisher`    | Successful publish to `ingest.raw`. Successful publish to `ingest.valid`. Broker throws → error propagated for outbox path. Routing key format for each platform/tier combination.                  | AmqpConnection                                                                                              |
| `ObservationIngestion`    | Full orchestration: valid batch → accept. Batch with one invalid item → mixed result. All duplicates → all marked duplicate. RabbitMQ failure → outbox written. dp_epsilon missing → item rejected. | ObservationValidator, ObservationDedupChecker, EventRepository, ObservationRepository, ObservationPublisher |

Privacy invariant unit tests:

```typescript
// tests/unit/privacy-invariants/dp-epsilon-required.spec.ts
describe('Privacy Invariant: dp_epsilon required', () => {
  it('rejects ObservationItemDto when dp_epsilon is missing', async () => {
    const dto = plainToInstance(ObservationItemDto, {
      platform: 'x_twitter',
      platform_post_id: 'a'.repeat(64),
      platform_author_id: 'b'.repeat(64),
      observed_at: new Date().toISOString(),
      obs_type: 'post',
      // dp_epsilon intentionally omitted
    });
    const errors = await validate(dto);
    expect(errors.find((e) => e.property === 'dp_epsilon')).toBeDefined();
  });

  it('rejects ObservationItemDto when dp_epsilon is 0', async () => {
    const dto = plainToInstance(ObservationItemDto, { dp_epsilon: 0 });
    const errors = await validate(dto);
    expect(errors.find((e) => e.property === 'dp_epsilon')).toBeDefined();
  });

  it('rejects ObservationItemDto when dp_epsilon is below 0.1', async () => {
    const dto = plainToInstance(ObservationItemDto, { dp_epsilon: 0.05 });
    const errors = await validate(dto);
    expect(errors.find((e) => e.property === 'dp_epsilon')).toBeDefined();
  });
});
```

### 11.2 Integration tests (`tests/integration/`)

Integration tests run against real PostgreSQL (with TimescaleDB), real Redis, and real RabbitMQ in Docker Compose. Timeout: 30 seconds.

```yaml
# docker-compose.test.yml (excerpt)
services:
  postgres:
    image: timescale/timescaledb:latest-pg16
    environment:
      POSTGRES_DB: dissipate_test
    ports: ['5432:5432']
  redis:
    image: redis:7-alpine
    ports: ['6379:6379']
  rabbitmq:
    image: rabbitmq:4-management
    ports: ['5672:5672', '15672:15672']
```

| Scenario                                                  | Assertions                                                                                                                                                                            |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /v1/observations/batch` — single valid item         | HTTP 202; observation written to DB; event written to DB; message on `ingest.raw`; message on `ingest.valid`; response `accepted: 1`                                                  |
| Batch of 100 valid items                                  | All 100 accepted; 100 events in DB; 100 observations in DB; 100 messages on `ingest.raw`; 100 on `ingest.valid`                                                                       |
| Same platform_post_id submitted twice                     | First: accepted. Second: duplicate. Only 1 observation row. `collector_count = 2`. Second message on `ingest.raw` with `is_duplicate: true`. No `ingest.valid` message for duplicate. |
| dp_epsilon missing on one item                            | That item rejected (DP_EPSILON_MISSING). Remaining items processed normally. Mixed result returned.                                                                                   |
| Invalid X-API-Key                                         | HTTP 401                                                                                                                                                                              |
| Valid key, rate limit exceeded                            | HTTP 429 with `Retry-After` header                                                                                                                                                    |
| `DELETE /v1/collector/data`                               | HTTP 202; collector soft-deleted; observations soft-deleted; deletion audit record created; deletion event on RabbitMQ                                                                |
| `GET /health/ready` with DB available                     | HTTP 200                                                                                                                                                                              |
| `GET /health/ready` with DB stopped                       | HTTP 503                                                                                                                                                                              |
| RabbitMQ unavailable during submit                        | HTTP 202 (write succeeds); outbox row created; OutboxPublisher delivers when broker recovers                                                                                          |
| Idempotent retry with same `Idempotency-Key`              | Second request returns same response without re-processing; no duplicate DB rows                                                                                                      |
| dp_epsilon NOT NULL invariant query                       | `SELECT COUNT(*) FROM observations WHERE dp_epsilon IS NULL = 0` after every batch insert                                                                                             |
| `POST /v1/observations/tier3-signal` with post_count = 40 | HTTP 422; rejection code AGGREGATE_BELOW_THRESHOLD                                                                                                                                    |
| `POST /v1/observations/tier3-signal` with post_count = 50 | HTTP 202; event written with event_type = 'tier3_aggregate'; message on `ingest.raw` with routing key `{platform}.tier3`                                                              |

### 11.3 Contract tests (message schema compatibility)

Contract tests verify that `IngestRawMessage` and `IngestValidMessage` produced by the Ingestion Service are compatible with consumers in `apps/worker`. Implemented using [Pact](https://pact.io/) (consumer-driven contract testing).

```
Consumer (apps/worker ValidationConsumer):
  Defines: expects IngestRawMessage with event_id, collector_id, tier, platform,
           observation, received_at, content_hash, is_duplicate, collector_trust_score.
  Does NOT expect: any field not in the IngestRawMessage interface.

Provider (apps/api ObservationPublisher):
  Verifies: every message published to ingest.raw satisfies the consumer contract.
  Verified against: Pact broker in CI on every merge to main.
```

Contract tests block CI on failure. Any change to `IngestRawMessage` or `IngestValidMessage` in `libs/queues` requires the consumer contract to be updated first (consumer-driven contracts).

### 11.4 Privacy invariant CI tests

Per §9.5 of the system design, these run as integration tests and block merges to protected branches:

```bash
npm run test:privacy:no-raw-text           # Assert no API response contains un-hashed text
npm run test:privacy:dp-epsilon-not-null   # SELECT COUNT(*) WHERE dp_epsilon IS NULL = 0
npm run test:privacy:pseudonymized-ids     # Assert platform_post_id in responses matches /^[0-9a-f]{64}$/
npm run test:privacy:no-hmac-keys         # Assert no API response or log contains a 256-bit hex key pattern
npm run test:config:key-not-in-env        # Assert no secret appears in environment variable inventory
```

---

## 12. Dependencies

### 12.1 Upstream

| Dependency                                | Interface                                                               | Notes                                                                                                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Browser extension collectors (Tier 2)** | `POST /v1/observations/batch` over HTTPS with `X-API-Key` header        | Extension's sync worker batches locally-stored observations and submits on a configurable interval (default: every 15 minutes). Sole producer of Tier 2 individual observation data. |
| **Browser extension collectors (Tier 3)** | `POST /v1/observations/tier3-signal` over HTTPS with `X-API-Key` header | Extension's aggregation worker computes population-level signals hourly and submits.                                                                                                 |

### 12.2 Downstream

| Dependency                                    | Interface                                                                                                       | Notes                                                                                                                                                                      |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **TimescaleDB**                               | Drizzle ORM over `pg` connection pool                                                                           | Writes to `events` and `observations` hypertables. Reads from `collectors` for auth. Reads from `events` for dedup. Schema defined in `libs/domain/database/schema/`.      |
| **Redis**                                     | `ioredis` client                                                                                                | API key cache (60s TTL), dedup cache (24h TTL), idempotency store (24h TTL), rate limit sorted-set counters.                                                               |
| **RabbitMQ**                                  | `RabbitmqService` (amqplib)                                                                                     | Publishes to `ingest.raw` and `ingest.valid` exchanges via `publishToExchange()`. Does not consume any queues — consumption is `apps/worker`.                              |
| **Analysis Pipeline workers (`apps/worker`)** | Consume from `q.validate` (bound to `ingest.raw.#`) and `q.dedup`, `q.trust_score` (bound to `ingest.valid.#`)  | These workers handle post-ingestion validation, deduplication confirmation, and trust scoring. The Ingestion Service has no awareness of them beyond publishing correctly. |
| **`libs/domain`**                             | TypeScript enums: `PlatformType`, `ObservationTypeEnum`, `SentimentLabel`, `StegoTriage`, `CollectorTier`       | Shared type definitions. Any change to enums requires a PostgreSQL migration if the enum is stored natively.                                                               |
| **`libs/queues`**                             | `IngestRawMessage`, `IngestValidMessage`, `DeletionEventMessage` interfaces; exchange and routing key constants | All message schema definitions live here for consumer-driven contract testing. The Ingestion Service and `apps/worker` both import from this shared library.               |

### 12.3 External service requirements

| Service     | Minimum version | Required feature                                                                            |
| ----------- | --------------- | ------------------------------------------------------------------------------------------- |
| PostgreSQL  | 16.x            | Required by TimescaleDB 2.x                                                                 |
| TimescaleDB | 2.x             | Hypertable creation, compression policies, scheduled jobs                                   |
| pgvector    | 0.7.x           | Not used by Ingestion Service directly; required for `embeddings` table in same DB instance |
| Redis       | 7.x             | `ZREMRANGEBYSCORE`, `ZADD`, pipeline (`multi`/`exec`) support                               |
| RabbitMQ    | 4.3.x           | Publisher confirms, quorum queues, management plugin (for DLQ purge during GDPR deletion)   |
| Node.js     | 22.x LTS        | Native `crypto.randomBytes`, ESM support, built-in fetch                                    |

---

_End of Ingestion Service Component Specification_
