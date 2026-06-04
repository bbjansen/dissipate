# Data Layer Component Spec

**Date**: 2026-05-17
**Status**: Implementation-ready
**Owner**: Core Platform
**Component**: Data Layer
**References**: Design doc §5.4, §6.3, §6.7, §6.8, §6.9, §9.4, §9.5, §13, §14; ADR-001, ADR-002, ADR-003, ADR-014; Research 009

---

## 1. Purpose & Responsibilities

### What this spec covers

The Data Layer is the **single source of truth for all persisted state** in Dissipate. It is the foundation component: every other component reads from or writes to it, and no other component has a persistence responsibility outside of it.

This spec defines:

- PostgreSQL / TimescaleDB schema — 13 table definitions, column types, constraints, and indexes
- pgvector integration — embedding storage, HNSW index configuration, and migration thresholds
- Local SQLite WASM schema — the Tier 1 browser extension schema stored in OPFS
- Drizzle ORM patterns — migration workflow, TimescaleDB-specific DDL handling, rollback rules
- Retention policy — table-by-table retention periods, TimescaleDB chunk policies, legal holds
- GDPR deletion cascade — the ordered SQL operations for a full collector erasure
- Privacy invariant as CI test — the SQL verification query and GitHub Actions integration
- Backup and recovery — schedule, validation, and point-in-time recovery window
- Scaling path — three-stage progression from MVP to Citus with concrete trigger criteria
- Query patterns — indexed access patterns, expected latency at 100M rows
- Component dependency graph — all consumers; this layer has no upstream dependencies

### What this spec does NOT cover

- **Business logic**: No campaign state machine transitions, trust score algorithms, or coordination detection. Those belong in the Analysis, Campaign, and Community components.
- **API surface**: No HTTP endpoints, DTO definitions, or NestJS controller logic.
- **Message routing**: No RabbitMQ exchange topology or consumer definitions.
- **ML model inference**: No embedding generation, CLIP inference, or bot scoring logic.
- **Authentication**: No API key management, JWT validation, or session handling.

The Data Layer provides schema, repositories, and migration tooling. It answers the question "what is stored and how is it structured". It does not answer "why" a record reached its current state.

---

## 2. PostgreSQL / TimescaleDB Schema

### 2.1 Extension Setup

Run once on the target PostgreSQL instance before any migrations are applied. These extensions must be present before `drizzle-kit migrate` runs.

```sql
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;       -- pgvector ≥ 0.7.0
CREATE EXTENSION IF NOT EXISTS pg_trgm;      -- trigram similarity
CREATE EXTENSION IF NOT EXISTS btree_gin;    -- GIN indexes on scalar types
CREATE EXTENSION IF NOT EXISTS pgcrypto;     -- gen_random_uuid()
```

### 2.2 Enum Types

Enum definitions must exist before any table that references them. Drizzle expresses enums via `pgEnum`; the following SQL is what Drizzle generates.

```sql
CREATE TYPE platform_type AS ENUM (
    'x_twitter', 'reddit', 'facebook', 'instagram', 'tiktok',
    'bluesky', 'telegram', 'youtube', 'mastodon', 'other'
);

CREATE TYPE observation_type AS ENUM (
    'post', 'reply', 'repost', 'quote', 'comment',
    'media', 'thread', 'poll', 'live', 'story', 'other'
);

CREATE TYPE sentiment_label AS ENUM (
    'positive', 'negative', 'neutral', 'mixed', 'unknown'
);

CREATE TYPE campaign_status AS ENUM (
    'detected', 'under_review', 'confirmed', 'disputed',
    'superseded', 'retracted', 'archived'
);

CREATE TYPE trust_tier AS ENUM (
    'unverified', 'provisional', 'trusted', 'verified', 'institutional'
);

CREATE TYPE edge_type AS ENUM (
    'replies_to', 'reposts', 'quotes', 'mentions',
    'co_posts_text', 'co_posts_url', 'co_posts_hashtag', 'co_posts_media',
    'co_replies_target', 'co_timing', 'follows',
    'identity_match', 'amplifies', 'semantic_similarity', 'image_similarity'
);

CREATE TYPE stego_triage AS ENUM (
    'not_checked', 'clean', 'suspicious', 'confirmed_payload', 'false_positive'
);
```

### 2.3 Table: `observations` (TimescaleDB Hypertable)

The core append-only event log for social media observations. This is the single most performance-critical table. It is a TimescaleDB hypertable partitioned by `observed_at` with 7-day chunks.

**Drizzle schema** (`src/infrastructure/database/schema/observations.schema.ts`):

```typescript
import {
  pgTable,
  uuid,
  text,
  timestamp,
  smallint,
  integer,
  real,
  boolean,
  customType,
  pgEnum,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// pgvector vector type — not natively in Drizzle core; declare via customType
const vector = (name: string, dimensions: number) =>
  customType<{ data: number[]; driverData: string }>({
    dataType() {
      return `vector(${dimensions})`;
    },
    toDriver(value: number[]) {
      return `[${value.join(',')}]`;
    },
    fromDriver(value: string) {
      return value.slice(1, -1).split(',').map(Number);
    },
  })(name);

export const platformTypeEnum = pgEnum('platform_type', [
  'x_twitter',
  'reddit',
  'facebook',
  'instagram',
  'tiktok',
  'bluesky',
  'telegram',
  'youtube',
  'mastodon',
  'other',
]);
export const observationTypeEnum = pgEnum('observation_type', [
  'post',
  'reply',
  'repost',
  'quote',
  'comment',
  'media',
  'thread',
  'poll',
  'live',
  'story',
  'other',
]);
export const sentimentEnum = pgEnum('sentiment_label', [
  'positive',
  'negative',
  'neutral',
  'mixed',
  'unknown',
]);
export const stegoTriageEnum = pgEnum('stego_triage', [
  'not_checked',
  'clean',
  'suspicious',
  'confirmed_payload',
  'false_positive',
]);

export const observations = pgTable(
  'observations',
  {
    // --- Identity ---
    observationId: uuid('observation_id').defaultRandom().notNull(),
    // observed_at is the partition key; must be part of the composite PK
    observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    // --- Platform identification (pseudonymized) ---
    platform: platformTypeEnum('platform').notNull(),
    // HMAC-pseudonymized platform-native post ID
    platformPostId: text('platform_post_id').notNull(),
    // HMAC-pseudonymized platform-native author ID
    platformAuthorId: text('platform_author_id').notNull(),

    // --- Temporal provenance ---
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),

    // --- Content classification ---
    obsType: observationTypeEnum('obs_type').notNull(),
    language: text('language'), // BCP-47

    // --- Text content (DP-noised or null per process-and-discard policy) ---
    // First 280 chars with Gaussian DP noise applied at collection time.
    // Never stores raw user text.
    textExcerpt: text('text_excerpt'),
    // SHA-256 of original text for co-tweet detection (exact match).
    textHash: text('text_hash'),
    textLength: integer('text_length'),

    // --- Cognitive compression tuple (feeds graph analysis) ---
    ccWho: text('cc_who'), // pseudonymized author
    ccWhom: text('cc_whom'), // pseudonymized target / mentioned entity
    ccCiting: text('cc_citing'), // URL, hashtag, or referenced content ID
    ccSentiment: sentimentEnum('cc_sentiment').default('unknown'),

    // --- Cascade position (temporal chain analysis) ---
    cascadeDepth: smallint('cascade_depth').default(0), // 0 = original
    cascadeRootId: uuid('cascade_root_id'),
    replyToId: text('reply_to_id'), // HMAC-SHA256 of platform post ID (64-char hex), nullable
    repostOfId: text('repost_of_id'), // HMAC-SHA256 of platform post ID (64-char hex), nullable

    // --- Engagement metrics (snapshot at collection time) ---
    likes: integer('likes'),
    reposts: integer('reposts'),
    replies: integer('replies'),
    quotes: integer('quotes'),
    views: integer('views'),
    bookmarks: integer('bookmarks'),

    // --- Media signals ---
    mediaCount: smallint('media_count').default(0),
    hasUrl: boolean('has_url').default(false),
    hasMedia: boolean('has_media').default(false),
    hashtags: text('hashtags').array(),
    urls: text('urls').array(), // HMAC-pseudonymized URLs where applicable

    // --- Steganography triage (see design §007) ---
    stegoFlag: stegoTriageEnum('stego_flag').default('not_checked'),
    stegoScore: real('stego_score'),
    stegoCheckedAt: timestamp('stego_checked_at', { withTimezone: true }),

    // --- Collection provenance ---
    collectorCount: smallint('collector_count').default(1),
    firstCollectorId: uuid('first_collector_id').notNull(),

    // --- Privacy budget (NOT NULL enforced: see §9.4) ---
    // Records the differential privacy epsilon applied to this observation's
    // text features before storage. Absence = privacy invariant violation.
    dpEpsilon: real('dp_epsilon').notNull(),

    // --- pgvector: DP-noised text embedding (384-dim, all-MiniLM-L6-v2) ---
    // Stored here for direct hypertable queries; also mirrored in embeddings table
    // for HNSW index (pgvector indexes are incompatible with TimescaleDB columnstore).
    // This column is queryable but not indexed via HNSW on the hypertable itself.
    embedding: vector('embedding', 384),

    // --- GDPR compliance ---
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletionReason: text('deletion_reason'),

    // --- Platform-specific fields (escape hatch) ---
    // e.g., Reddit subreddit, TikTok duet_info, Bluesky facets
    platformData: text('platform_data') // JSONB stored as text in Drizzle; cast in queries
      .$type<Record<string, unknown>>()
      .default({}),
  },
  (table) => ({
    // Composite PK: observation_id + observed_at (TimescaleDB requires partition key in PK)
    pk: { columns: [table.observationId, table.observedAt] },

    // Unique: one canonical record per platform post
    uqPlatformPost: uniqueIndex('uq_observations_platform_post').on(
      table.platform,
      table.platformPostId
    ),

    // Symbolic lane indexes (B-tree)
    idxPlatformAuthor: index('idx_obs_platform_author').on(
      table.platform,
      table.platformAuthorId,
      table.observedAt
    ),
    idxObsType: index('idx_obs_type_time').on(table.obsType, table.observedAt),
    idxCascadeRoot: index('idx_obs_cascade_root').on(table.cascadeRootId, table.cascadeDepth),
    idxReplyTo: index('idx_obs_reply_to')
      .on(table.replyToId)
      .where(sql`reply_to_id IS NOT NULL`),
    idxRepostOf: index('idx_obs_repost_of')
      .on(table.repostOfId)
      .where(sql`repost_of_id IS NOT NULL`),
    idxStego: index('idx_obs_stego')
      .on(table.stegoFlag)
      .where(sql`stego_flag IN ('suspicious', 'confirmed_payload')`),
    idxDeleted: index('idx_obs_deleted')
      .on(table.deletedAt)
      .where(sql`deleted_at IS NOT NULL`),
    // Hash index for exact co-tweet matching
    idxTextHash: index('idx_obs_text_hash').using('hash').on(table.textHash),
    // Composite for temporal co-action queries
    idxAuthorTime: index('idx_obs_author_time').on(table.platformAuthorId, table.observedAt),

    // Lexical lane indexes (GIN)
    idxHashtags: index('idx_obs_hashtags').using('gin').on(table.hashtags),
    idxUrls: index('idx_obs_urls').using('gin').on(table.urls),
    idxTextTrgm: index('idx_obs_text_trgm')
      .using('gin')
      .on(sql`text_excerpt gin_trgm_ops`),
    idxPlatformData: index('idx_obs_platform_data')
      .using('gin')
      .on(sql`platform_data jsonb_path_ops`),
  })
);
```

**TimescaleDB DDL** (expressed as raw SQL inside a Drizzle migration file — see §5):

```sql
-- Convert to hypertable partitioned by observed_at, 7-day chunks.
-- Must run AFTER the CREATE TABLE but BEFORE any index creation on the table.
SELECT create_hypertable(
  'observations',
  by_range('observed_at', INTERVAL '7 days')
);

-- Stage 2+ only: enable compression.
-- compress_after must be >= 2x chunk interval (14 days for 7-day chunks).
-- segmentby platform allows per-platform chunk scans.
ALTER TABLE observations SET (
  timescaledb.compress,
  timescaledb.compress_segmentby = 'platform',
  timescaledb.compress_orderby = 'observed_at DESC'
);

SELECT add_compression_policy('observations', INTERVAL '14 days');

-- Retention: drop chunks older than 12 months (ADR-014).
SELECT add_retention_policy('observations', INTERVAL '12 months');
```

### 2.4 Table: `campaigns`

Campaign state machine records. Created by the Detection Engine, transitioned by human analysts, consumed by the Dashboard and API.

**Drizzle schema** (`src/infrastructure/database/schema/campaigns.schema.ts`):

```typescript
import {
  pgTable,
  uuid,
  text,
  timestamp,
  smallint,
  integer,
  real,
  boolean,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum, edgeTypeEnum, campaignStatusEnum } from './enums.schema';

export const campaigns = pgTable(
  'campaigns',
  {
    campaignId: uuid('campaign_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    // --- Campaign identity ---
    name: text('name'),
    slug: text('slug').unique(),
    status: campaignStatusEnum('status').notNull().default('detected'),

    // --- Temporal extent (derived from observations) ---
    firstActivityAt: timestamp('first_activity_at', { withTimezone: true }).notNull(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).notNull(),
    peakActivityAt: timestamp('peak_activity_at', { withTimezone: true }),
    durationHours: real('duration_hours'),

    // --- Scale metrics (aggregated counts, never raw observation references) ---
    accountCount: integer('account_count').default(0),
    observationCount: integer('observation_count').default(0),
    edgeCount: integer('edge_count').default(0),
    platformCount: smallint('platform_count').default(1),

    // --- Platform coverage ---
    platforms: platformTypeEnum('platforms')
      .array()
      .notNull()
      .default(sql`'{}'`),

    // --- Narrative analysis ---
    primaryNarratives: text('primary_narratives').array(),
    primaryHashtags: text('primary_hashtags').array(),
    primaryUrls: text('primary_urls').array(), // HMAC-pseudonymized
    targetEntities: text('target_entities').array(), // pseudonymized
    languages: text('languages').array(), // BCP-47

    // --- Coordination characteristics ---
    coordinationTypes: edgeTypeEnum('coordination_types')
      .array()
      .default(sql`'{}'`),
    meanTimeDeltaS: real('mean_time_delta_s'),
    coordinationScore: real('coordination_score').default(0.0).notNull(),

    // Confidence breakdown (structural, temporal, content, behavioral)
    confidenceStructural: real('confidence_structural'),
    confidenceTemporal: real('confidence_temporal'),
    confidenceContent: real('confidence_content'),
    confidenceBehavioral: real('confidence_behavioral'),

    // --- Supersession chain (for evolving assessments) ---
    // This campaign replaced another (it is the newer, more complete assessment)
    supersedesId: uuid('supersedes_id').references(
      (): ReturnType<typeof campaigns.campaignId.getSQL> => campaigns.campaignId
    ),
    // This campaign was replaced (pointer to newer assessment)
    supersededById: uuid('superseded_by_id'),
    mergeSourceIds: uuid('merge_source_ids').array(),

    // --- Analyst attribution ---
    detectedBy: text('detected_by').notNull().default('system'),
    confirmedBy: text('confirmed_by'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    reviewNotes: text('review_notes'),

    // --- Publication ---
    publicSummary: text('public_summary'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    reportUrl: text('report_url'),

    metadata: text('metadata').$type<Record<string, unknown>>().default({}),
  },
  (table) => ({
    idxStatus: index('idx_campaigns_status').on(table.status, table.lastActivityAt),
    idxScore: index('idx_campaigns_score')
      .on(table.coordinationScore)
      .where(sql`status IN ('confirmed', 'under_review')`),
    idxPlatforms: index('idx_campaigns_platforms').using('gin').on(table.platforms),
    idxSupersedes: index('idx_campaigns_supersedes')
      .on(table.supersedesId)
      .where(sql`supersedes_id IS NOT NULL`),
    idxNarratives: index('idx_campaigns_narratives').using('gin').on(table.primaryNarratives),
    idxHashtags: index('idx_campaigns_hashtags').using('gin').on(table.primaryHashtags),
    idxTimeRange: index('idx_campaigns_time_range').on(table.firstActivityAt, table.lastActivityAt),
  })
);
```

### 2.5 Table: `campaign_observations`

Junction table: which observations contribute evidence to which campaign. This is a many-to-many relationship managed by the Campaign Consolidation worker. Individual rows are deleted when observations are deleted under retention or GDPR erasure; campaign aggregate counts remain.

```typescript
export const campaignObservations = pgTable(
  'campaign_observations',
  {
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.campaignId, { onDelete: 'cascade' }),
    observationId: uuid('observation_id').notNull(), // no FK: hypertable PK is composite
    observedAt: timestamp('observed_at', { withTimezone: true }).notNull(), // needed to locate hypertable row
    addedAt: timestamp('added_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    // Weight of this observation's contribution to the campaign evidence score
    contributionWeight: real('contribution_weight').default(1.0),
    // Which edge types this observation contributed (e.g., co_posts_text, co_timing)
    contributedEdgeTypes: edgeTypeEnum('contributed_edge_types').array(),
  },
  (table) => ({
    pk: { columns: [table.campaignId, table.observationId] },
    idxByCampaign: index('idx_co_by_campaign').on(table.campaignId, table.addedAt),
    idxByObservation: index('idx_co_by_observation').on(table.observationId),
  })
);
```

### 2.6 Table: `collectors`

Browser extension contributor profiles. Trust scoring, tier management, HMAC key metadata. Pseudonymized at rest via `collector_hash`.

```typescript
export const collectors = pgTable(
  'collectors',
  {
    collectorId: uuid('collector_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    // HMAC of the collector's device/identity. Never stores real identity.
    collectorHash: text('collector_hash').notNull().unique(),
    displayName: text('display_name'),

    // --- Trust ---
    trustTier: trustTierEnum('trust_tier').notNull().default('unverified'),
    trustScore: real('trust_score').notNull().default(0.5), // 0.0–1.0
    trustUpdatedAt: timestamp('trust_updated_at', { withTimezone: true }),

    // --- Activity metrics ---
    totalSubmissions: integer('total_submissions').default(0),
    acceptedSubmissions: integer('accepted_submissions').default(0),
    rejectedSubmissions: integer('rejected_submissions').default(0),
    uniqueObservations: integer('unique_observations').default(0),
    acceptanceRate: real('acceptance_rate').default(0.0),

    // --- Platform coverage ---
    platformsCovered: platformTypeEnum('platforms_covered')
      .array()
      .default(sql`'{}'`),
    primaryPlatform: platformTypeEnum('primary_platform'),

    // --- Quality indicators ---
    avgLatencyMs: real('avg_latency_ms'),
    consistencyScore: real('consistency_score').default(0.5),
    freshnessScore: real('freshness_score').default(0.5),

    // --- Sybil detection among collectors ---
    overlapScore: real('overlap_score').default(0.0),

    // --- HMAC key metadata (key material never stored here; lives in KMS) ---
    // Tracks which key version was used to pseudonymize this collector's observations,
    // enabling re-pseudonymization during key rotation without exposing the key.
    hmacKeyVersion: text('hmac_key_version'),
    hmacKeyRotatedAt: timestamp('hmac_key_rotated_at', { withTimezone: true }),

    // --- Extension metadata ---
    extensionVersion: text('extension_version'),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
    active: boolean('active').default(true),

    // --- Consent ---
    consentVersion: text('consent_version'),
    consentGivenAt: timestamp('consent_given_at', { withTimezone: true }),
    dataRetentionPreference: text('data_retention_preference').default('90d'),

    // --- GDPR ---
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletionReason: text('deletion_reason'),

    collectorConfig: text('collector_config').$type<Record<string, unknown>>().default({}),
  },
  (table) => ({
    idxTrust: index('idx_collectors_trust').on(table.trustTier, table.trustScore),
    idxActive: index('idx_collectors_active')
      .on(table.lastActiveAt)
      .where(sql`active = true`),
    idxOverlap: index('idx_collectors_overlap')
      .on(table.overlapScore)
      .where(sql`overlap_score > 0.5`),
    idxPlatforms: index('idx_collectors_platforms').using('gin').on(table.platformsCovered),
    idxDeleted: index('idx_collectors_deleted')
      .on(table.deletedAt)
      .where(sql`deleted_at IS NOT NULL`),
  })
);
```

### 2.7 Table: `guardian_votes`

Quorum tracking for campaign state machine transitions. Each row records one Guardian vote on one campaign transition. Five Guardians form a quorum panel; majority rules. Records are immutable once written.

```typescript
export const guardianVotes = pgTable(
  'guardian_votes',
  {
    voteId: uuid('vote_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.campaignId),

    // The transition being voted on (e.g., 'under_review->confirmed')
    transitionType: text('transition_type').notNull(),

    // Pseudonymized Guardian identifier
    guardianId: text('guardian_id').notNull(),

    // The vote decision
    vote: text('vote').notNull(), // 'confirm' | 'dispute' | 'retract' | 'abstain'

    // Reasoning note (required for confirm/dispute votes; stored as analyst annotation,
    // not exposed in public outputs)
    reasoningNote: text('reasoning_note'),

    // Diversity check: whether this Guardian's vote contribution met the
    // diversity threshold (prevents homogeneity flags in split decisions)
    diversityMet: boolean('diversity_met'),

    // Escalation flag: set when 3/2 split reaches staff arbitration
    escalated: boolean('escalated').default(false),
  },
  (table) => ({
    idxByCampaign: index('idx_votes_by_campaign').on(table.campaignId, table.createdAt),
    idxByGuardian: index('idx_votes_by_guardian').on(table.guardianId, table.createdAt),
    idxTransition: index('idx_votes_transition').on(table.campaignId, table.transitionType),
    // Unique: one vote per guardian per campaign transition type
    uqGuardianVote: { columns: [table.campaignId, table.transitionType, table.guardianId] },
  })
);
```

### 2.8 Table: `deletion_log`

Immutable GDPR erasure audit trail. Every deletion event (DSAR Art. 17, retention policy trigger, regulatory hold expiry) writes one row. This table is never deleted from; rows are retained for the full 36-month audit log period.

```typescript
export const deletionLog = pgTable(
  'deletion_log',
  {
    deletionId: uuid('deletion_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    // Scope of deletion
    deletionType: text('deletion_type').notNull(),
    // 'gdpr_art17' | 'retention_policy' | 'regulatory_hold_expired' | 'collector_request'

    // The collector (pseudonymized) whose data was deleted
    collectorHash: text('collector_hash').notNull(),

    // Which tables were affected and approximate row counts
    tablesAffected: text('tables_affected').array().notNull(), // e.g. ['observations','embeddings']
    observationsDeleted: integer('observations_deleted').default(0),
    embeddingsDeleted: integer('embeddings_deleted').default(0),
    edgesDeleted: integer('edges_deleted').default(0),
    mediaFingerprintsDeleted: integer('media_fingerprints_deleted').default(0),

    // Campaign supersession: were any campaign_observations rows affected?
    campaignObservationsRemoved: integer('campaign_observations_removed').default(0),
    // Were campaign objects updated (aggregate counts decremented)?
    campaignsUpdated: integer('campaigns_updated').default(0),

    // Whether a regulatory hold delayed hard-delete
    regulatoryHoldApplied: boolean('regulatory_hold_applied').default(false),
    holdLiftedAt: timestamp('hold_lifted_at', { withTimezone: true }),

    // Who/what triggered the deletion
    triggeredBy: text('triggered_by').notNull(), // 'dsar_request' | 'retention_job' | 'admin'
    requestReference: text('request_reference'), // ticket ID or DSAR reference number

    // Completion confirmation
    completedAt: timestamp('completed_at', { withTimezone: true }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verifiedBy: text('verified_by'),
  },
  (table) => ({
    idxByDate: index('idx_deletion_log_date').on(table.createdAt),
    idxByCollector: index('idx_deletion_log_collector').on(table.collectorHash),
    idxByType: index('idx_deletion_log_type').on(table.deletionType, table.createdAt),
  })
);
```

### 2.9 Table: `events_log`

Immutable append-only audit log for governance events: ingestion events, analyst decisions, model retraining triggers, GDPR requests, system events. Every ingestion event is recorded here regardless of deduplication outcome. Used as the source of truth for retraining pipelines and supervisory authority reporting. Partitioned as a TimescaleDB hypertable by `received_at` with 1-day chunks.

```typescript
export const eventsLog = pgTable(
  'events_log',
  {
    eventId: uuid('event_id').defaultRandom().notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    // Source
    collectorId: uuid('collector_id').notNull(),
    platform: platformTypeEnum('platform').notNull(),
    // HMAC-pseudonymized platform post ID
    platformPostId: text('platform_post_id').notNull(),

    // Event classification
    eventType: text('event_type').notNull(),
    // e.g., 'observation_submitted', 'observation_deduplicated', 'campaign_state_change',
    //       'model_retrain_triggered', 'gdpr_deletion_started', 'analyst_decision'

    // Deduplication outcome
    payloadHash: text('payload_hash').notNull(), // SHA-256 of raw payload (hex)
    payloadSize: integer('payload_size').notNull(),
    deduplicated: boolean('deduplicated').notNull().default(false),
    // FK to observations — null if rejected, filtered, or not yet processed
    observationId: uuid('observation_id'),
    processingMs: integer('processing_ms'),

    // Collector overlap count (number of other collectors submitting same item)
    collectorOverlap: smallint('collector_overlap').default(0),

    // Raw payload retained for 72 hours, then NULLed (ADR-014)
    // NULLed in-place by the retention job; event metadata rows are never deleted.
    rawPayload: text('raw_payload').$type<Record<string, unknown> | null>(),
  },
  (table) => ({
    // Composite PK: event_id + received_at (TimescaleDB partition key requirement)
    pk: { columns: [table.eventId, table.receivedAt] },

    idxCollector: index('idx_events_collector').on(table.collectorId, table.receivedAt),
    idxPlatformPost: index('idx_events_platform_post').on(
      table.platform,
      table.platformPostId,
      table.receivedAt
    ),
    idxPayloadHash: index('idx_events_payload_hash').using('hash').on(table.payloadHash),
    idxEventType: index('idx_events_type').on(table.eventType, table.receivedAt),
  })
);
```

**TimescaleDB DDL for events_log**:

```sql
SELECT create_hypertable(
  'events_log',
  by_range('received_at', INTERVAL '1 day')
);

-- Stage 2+: compress after 2 days (>= 2x the 1-day chunk interval)
ALTER TABLE events_log SET (
  timescaledb.compress,
  timescaledb.compress_segmentby = 'platform',
  timescaledb.compress_orderby   = 'received_at DESC'
);
SELECT add_compression_policy('events_log', INTERVAL '2 days');

-- raw_payload NULL policy: NULL the column on rows older than 72 hours.
-- This is not a chunk-drop retention policy; it is an UPDATE on living rows.
-- Implemented as a TimescaleDB scheduled job or a nightly NestJS cron:
UPDATE events_log
SET raw_payload = NULL
WHERE received_at < now() - INTERVAL '72 hours'
  AND raw_payload IS NOT NULL;

-- Metadata retention: retain event rows for 1 year, then drop chunks.
SELECT add_retention_policy('events_log', INTERVAL '12 months');
```

### 2.10 Table: `selector_configs`

Platform adapter selector versions. Tracks which CSS/XPath selectors are active for each platform scraper, enabling hot-swap without deployment. Consumed by the Collector Bridge worker.

```typescript
export const selectorConfigs = pgTable(
  'selector_configs',
  {
    configId: uuid('config_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    platform: platformTypeEnum('platform').notNull(),
    // Semantic version of the selector set
    version: text('version').notNull(), // e.g., '2.3.1'
    active: boolean('active').notNull().default(false),

    // Selector payload: mapping of field name -> CSS selector or XPath
    selectors: text('selectors').$type<Record<string, string>>().notNull(),

    // Which extension versions are compatible with this selector set
    minExtensionVersion: text('min_extension_version'),
    maxExtensionVersion: text('max_extension_version'),

    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedBy: text('published_by'),
    changeNotes: text('change_notes'),
  },
  (table) => ({
    idxActivePlatform: index('idx_selectors_active_platform')
      .on(table.platform, table.active)
      .where(sql`active = true`),
    uqPlatformVersion: { columns: [table.platform, table.version] },
  })
);
```

### 2.11 Table: `model_versions`

ML model weight registry. Tracks every model checkpoint deployed to the inference workers. Provides the audit trail required for retraining governance. Consumed by the ML Scoring and Retraining components.

```typescript
export const modelVersions = pgTable(
  'model_versions',
  {
    modelVersionId: uuid('model_version_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    // Model identity
    modelName: text('model_name').notNull(), // e.g., 'bot-scorer-v2', 'narrative-clusterer-v1'
    modelType: text('model_type').notNull(), // 'bot_scorer' | 'narrative_clusterer' | 'embedding'
    version: text('version').notNull(), // semantic version
    active: boolean('active').notNull().default(false),

    // Artifact location (object storage path or registry reference)
    artifactUri: text('artifact_uri').notNull(),
    artifactHash: text('artifact_hash').notNull(), // SHA-256 of weights file
    artifactSizeBytes: integer('artifact_size_bytes'),

    // Training metadata
    trainedAt: timestamp('trained_at', { withTimezone: true }),
    trainingDatasetRef: text('training_dataset_ref'),
    trainingObservationCount: integer('training_observation_count'),

    // Performance metrics from validation run
    validationMetrics: text('validation_metrics').$type<Record<string, number>>(),

    // Deployment
    deployedAt: timestamp('deployed_at', { withTimezone: true }),
    deployedBy: text('deployed_by'),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    retiredReason: text('retired_reason'),
  },
  (table) => ({
    idxActive: index('idx_model_versions_active')
      .on(table.modelName, table.active)
      .where(sql`active = true`),
    uqModelVersion: { columns: [table.modelName, table.version] },
    idxByType: index('idx_model_versions_type').on(table.modelType, table.createdAt),
  })
);
```

### 2.12 Table: `embeddings`

DP-noised sentence embeddings per observation. Stored in a separate non-hypertable to allow HNSW indexing (incompatible with TimescaleDB columnstore). See §3.1 for the architectural rationale.

```typescript
// embeddings table — stores DP-noised sentence embeddings per observation
export const embeddings = pgTable('embeddings', {
  id: uuid('id').primaryKey().defaultRandom(),
  observationId: uuid('observation_id').references(() => observations.id, { onDelete: 'cascade' }),
  embeddingVector: vector('embedding_vector', { dimensions: 384 }),
  dpEpsilon: decimal('dp_epsilon', { precision: 10, scale: 4 }).notNull(), // privacy invariant
  modelVersion: text('model_version').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
```

### 2.13 Table: `accounts`

Pseudonymized account-level aggregates. This table holds derived account-level signals (trust scores, activity counts) keyed on the HMAC pseudonym. It never stores raw platform identities. The `trust_score_current` column is a continuous value in [0.0, 1.0]; trust bands (A/B/C/D) are derived values — see §2.16.

```typescript
// accounts table — pseudonymized account-level aggregates (NOT raw identities)
export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    platformAuthorId: text('platform_author_id').notNull().unique(), // HMAC pseudonym
    platform: text('platform').notNull(),
    firstSeenAt: timestamp('first_seen_at').notNull(),
    lastSeenAt: timestamp('last_seen_at').notNull(),
    observationCount: integer('observation_count').notNull().default(0),
    trustScoreCurrent: decimal('trust_score_current', { precision: 5, scale: 4 }),
    deletedAt: timestamp('deleted_at'), // soft-delete for GDPR
    automationScore: real('automation_score'), // Bot probability [0.0, 1.0], from MLEnsembleWorker
    coordinationScore: real('coordination_score'), // CIB involvement probability [0.0, 1.0], from Campaign Detection Layer 3
    postingRegularity: real('posting_regularity'), // Statistical regularity of posting intervals [0.0, 1.0]
    avgPostIntervalS: integer('avg_post_interval_s'), // Average seconds between posts
    burstScore: real('burst_score'), // Burst posting intensity [0.0, 1.0]
    lastScoredAt: timestamp('last_scored_at', { withTimezone: true }), // When MLEnsembleWorker last updated scores
    profileEmbedding: vector('profile_embedding', { dimensions: 128 }), // Account behavioral embedding (DP-noised)
  },
  (table) => ({
    profileEmbeddingIdx: index('idx_accounts_profile_embedding')
      .using('hnsw')
      .on(table.profileEmbedding)
      .with({ m: 16, ef_construction: 64 }),
  })
);
```

### 2.14 Table: `edges`

Typed coordination graph edges. Each row records a directional coordination signal between two pseudonymized accounts within a time window. Edges are the primary input to the campaign consolidation graph analysis.

```typescript
// edges table — typed coordination graph edges
export const edges = pgTable('edges', {
  id: uuid('id').primaryKey().defaultRandom(),
  // FK constraint not enforced at DB level (platform_author_id is the natural key, not accounts.id)
  sourcePlatformAuthorId: text('source_platform_author_id').notNull(), // References accounts.platform_author_id
  targetPlatformAuthorId: text('target_platform_author_id').notNull(), // References accounts.platform_author_id
  platform: platformEnum('platform').notNull(), // Must match both accounts' platform
  edgeType: text('edge_type').notNull(), // 'temporal_co_action' | 'shared_url' | 'shared_hashtag' | 'reply' | 'repost' | 'image_fingerprint'
  weight: decimal('weight', { precision: 8, scale: 6 }).notNull(),
  windowStart: timestamp('window_start').notNull(),
  windowEnd: timestamp('window_end').notNull(),
  campaignId: uuid('campaign_id').references(() => campaigns.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
```

### 2.15 Table: `media_fingerprints`

Perceptual hash and CLIP embedding fingerprints for media attached to observations. `mediaUrl` is nulled after deletion to comply with data minimisation; the fingerprints themselves are retained for cross-campaign media similarity detection until the parent observation is deleted.

```typescript
// media_fingerprints table — perceptual hash and CLIP embedding fingerprints
export const mediaFingerprints = pgTable('media_fingerprints', {
  id: uuid('id').primaryKey().defaultRandom(),
  observationId: uuid('observation_id').references(() => observations.id, { onDelete: 'cascade' }),
  mediaUrl: text('media_url'), // nullable after deletion
  pHash: text('p_hash'), // perceptual hash (64-bit hex)
  clipEmbedding: vector('clip_embedding', { dimensions: 512 }), // CLIP ViT embedding
  mediaType: text('media_type').notNull(), // 'image' | 'video' | 'audio'
  fingerprintedAt: timestamp('fingerprinted_at').defaultNow().notNull(),
});
```

HNSW indexes for the two new vector columns (added in the same migration that creates these tables):

```sql
-- embeddings table: sentence embedding ANN index (384-dim all-MiniLM-L6-v2 / bge-small-en)
-- m=24 for higher graph connectivity; ef_construction=200 for better build-time recall.
CREATE INDEX idx_embeddings_vector_hnsw ON embeddings
    USING hnsw (embedding_vector vector_cosine_ops)
    WITH (m = 24, ef_construction = 200);

-- media_fingerprints: CLIP visual similarity (512-dim ViT-B/32)
CREATE INDEX idx_media_fingerprints_clip_hnsw ON media_fingerprints
    USING hnsw (clip_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 200);
```

### 2.16 Trust Score Band Definitions

The `trust_score_current` column in `accounts` (and `trust_score` in `collectors`) stores a continuous value in [0.0, 1.0]. Trust bands are **derived values** computed at query time — they are not stored columns. The numeric thresholds are:

| Band | Range       | Interpretation                 |
| ---- | ----------- | ------------------------------ |
| A    | ≥ 0.90      | Highly trustworthy             |
| B    | 0.70 – 0.89 | Trustworthy                    |
| C    | 0.50 – 0.69 | Uncertain                      |
| D    | < 0.50      | Low trust / likely inauthentic |

To derive the band in a query:

```sql
CASE
    WHEN trust_score_current >= 0.90 THEN 'A'
    WHEN trust_score_current >= 0.70 THEN 'B'
    WHEN trust_score_current >= 0.50 THEN 'C'
    ELSE 'D'
END AS trust_band
```

---

## 3. pgvector Integration

### 3.1 Embedding Storage Architecture

pgvector columns exist in two locations with distinct purposes:

| Location                      | Column                          | Dimensions | Purpose                                                                           | HNSW index |
| ----------------------------- | ------------------------------- | ---------- | --------------------------------------------------------------------------------- | ---------- |
| `observations`                | `embedding vector(384)`         | 384        | Direct hypertable query; no HNSW here (incompatible with TimescaleDB columnstore) | No         |
| `embeddings` (separate table) | `embedding vector(1024)`        | Up to 1024 | Full HNSW ANN search; dense-lane retrieval                                        | Yes        |
| `accounts`                    | `profile_embedding vector(128)` | 128        | Cross-platform identity resolution                                                | Yes        |
| `media_fingerprints`          | `clip_embedding vector(512)`    | 512        | Visual similarity for co-media detection                                          | Yes        |

The `embeddings` table is a **separate, non-hypertable** table. This isolation is required: pgvector HNSW indexes are incompatible with TimescaleDB's columnstore compression. Mixing them on the same table prevents columnstore from being applied. The `observations.embedding` column provides a fast approximate similarity lookup within a single time-bounded chunk; the `embeddings` table carries the full HNSW graph for cross-time queries.

### 3.2 HNSW Index Creation

Run as raw SQL in a Drizzle migration. HNSW index builds are single-threaded; schedule during low-traffic windows for large datasets.

```sql
-- embeddings table: primary ANN index (384-dim all-MiniLM-L6-v2 / bge-small-en)
-- m=24 increases graph connectivity for higher recall at query time.
-- ef_construction=200 increases build-time quality (higher = better recall, slower build).
CREATE INDEX idx_embeddings_hnsw ON embeddings
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 24, ef_construction = 200);

-- accounts: profile embedding (128-dim behavioral feature vector)
CREATE INDEX idx_accounts_profile_emb ON accounts
    USING hnsw (profile_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 128);

-- media_fingerprints: CLIP visual similarity (512-dim ViT-B/32)
CREATE INDEX idx_media_clip_emb ON media_fingerprints
    USING hnsw (clip_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 200);
```

### 3.3 Cosine Similarity Query Pattern

The standard ANN query for semantic clustering. The `<=>` operator is pgvector cosine distance (1 - cosine_similarity). Lower distance = more similar.

```sql
-- Find top-50 observations semantically similar to a query embedding.
-- $1 = query vector as '[0.12, 0.45, ...]' (384 dims)
-- $2 = minimum observed_at (time-bound the search window)
-- ef_search controls recall-speed tradeoff at query time (higher = better recall, slower)
SET LOCAL hnsw.ef_search = 100;

SELECT
    e.observation_id,
    e.embedding <=> $1::vector AS distance,
    o.platform,
    o.observed_at,
    o.cc_sentiment
FROM embeddings e
JOIN observations o
    ON e.observation_id = o.observation_id
    AND o.observed_at >= $2
WHERE e.model_name = 'all-MiniLM-L6-v2'
  AND o.deleted_at IS NULL
ORDER BY distance ASC
LIMIT 50;
```

**With payload filtering** (post-ANN SQL filter — acceptable at <10M vectors):

```sql
-- Same query, filtered to a specific platform and campaign status.
-- The ANN search runs first, then SQL WHERE filters the result set.
-- At Qdrant migration time, the payload filter moves into the Qdrant query itself.
SET LOCAL hnsw.ef_search = 200;  -- higher ef_search compensates for filtered-out candidates

SELECT
    e.observation_id,
    e.embedding <=> $1::vector AS distance
FROM embeddings e
JOIN observations o ON e.observation_id = o.observation_id
JOIN campaign_observations co ON o.observation_id = co.observation_id
WHERE e.model_name = 'all-MiniLM-L6-v2'
  AND o.platform = $2
  AND o.deleted_at IS NULL
ORDER BY distance ASC
LIMIT 20;
```

### 3.4 Migration Trigger: pgvector to Qdrant

Migration is triggered when **any one** of the following conditions is reached (ADR-003):

| Metric                  | Threshold         | Prometheus alert at 80% |
| ----------------------- | ----------------- | ----------------------- |
| `embeddings` row count  | > 10,000,000 rows | > 8,000,000             |
| HNSW index rebuild time | > 2 hours         | > 1.5 hours             |
| ANN query p95 latency   | > 200ms           | > 160ms                 |

Monitor via:

```sql
-- Row count (runs against pg_stat_user_tables for low overhead)
SELECT reltuples::bigint AS estimated_rows
FROM pg_class
WHERE relname = 'embeddings';

-- Index size (tracks when HNSW graph becomes expensive to maintain)
SELECT pg_size_pretty(pg_relation_size('idx_embeddings_hnsw')) AS hnsw_index_size;
```

When migration is triggered:

1. Stand up Qdrant service (separate deployment, not co-located with PostgreSQL).
2. Export embeddings table to Qdrant via a bounded data pipeline job.
3. Rebuild HNSW in Qdrant (multithreaded; significantly faster than single-threaded pgvector).
4. Dual-write to both pgvector and Qdrant during validation window.
5. Switch ANN queries to Qdrant, remove pgvector HNSW indexes, retain pgvector metadata columns.

---

## 4. Local SQLite Schema (Browser Extension)

### 4.1 Storage Mechanism

The browser extension stores Tier 1 data in **SQLite WASM** (`wa-sqlite`) running in a Web Worker, backed by **OPFS** (Origin Private File System) via `OPFSCoopSyncVHS`. OPFS provides persistent, sandboxed, per-origin storage that survives browser restarts. Maximum practical size before OPFS performance degrades is approximately 500MB (ADR-014 / design §5.5).

### 4.2 Key Differences from Server Schema

| Aspect                  | Server (PostgreSQL + TimescaleDB)  | Extension (SQLite WASM)                                               |
| ----------------------- | ---------------------------------- | --------------------------------------------------------------------- |
| TimescaleDB hypertables | Yes (7-day / 1-day chunks)         | No; SQLite uses a single table per logical entity                     |
| pgvector HNSW           | Yes (separate embeddings table)    | No; vector similarity via linear scan (acceptable at local scale)     |
| Pseudonymization        | HMAC applied before server storage | HMAC applied locally before local storage; no raw IDs anywhere        |
| DP noise                | Applied before server sync         | Applied locally at collection time; already noised before local write |
| Enum types              | PostgreSQL native ENUMs            | TEXT with CHECK constraints                                           |
| JSONB                   | Native JSONB operators             | TEXT column, parsed in application layer                              |
| Partitioning            | TimescaleDB                        | None; pruning via DELETE on oldest rows by `observed_at`              |
| Retention enforcement   | TimescaleDB retention policies     | Periodic DELETE job in the SQLite Worker                              |

### 4.3 Local Tables

```sql
-- local_observations: pseudonymized observations collected by this browser session.
-- Mirrors a subset of the server observations schema.
CREATE TABLE IF NOT EXISTS local_observations (
    observation_id    TEXT NOT NULL PRIMARY KEY,  -- UUID, locally generated
    observed_at       INTEGER NOT NULL,           -- Unix timestamp ms
    platform          TEXT NOT NULL
        CHECK (platform IN ('x_twitter','reddit','facebook','instagram','tiktok',
                            'bluesky','telegram','youtube','mastodon','other')),
    platform_post_id  TEXT NOT NULL,              -- HMAC-pseudonymized (already done)
    platform_author_id TEXT NOT NULL,             -- HMAC-pseudonymized
    obs_type          TEXT NOT NULL,
    text_excerpt      TEXT,                       -- DP-noised or null
    text_hash         TEXT,                       -- SHA-256 hex of original text
    hashtags          TEXT,                       -- JSON array stored as text
    urls              TEXT,                       -- JSON array, HMAC-pseudonymized
    cc_who            TEXT,
    cc_whom           TEXT,
    cc_citing         TEXT,
    cc_sentiment      TEXT DEFAULT 'unknown',
    dp_epsilon        REAL NOT NULL,              -- privacy budget; never null
    embedding         TEXT,                       -- JSON array (384-dim, DP-noised)
    has_url           INTEGER DEFAULT 0,          -- SQLite bool
    has_media         INTEGER DEFAULT 0,
    media_count       INTEGER DEFAULT 0,
    likes             INTEGER,
    reposts           INTEGER,
    replies           INTEGER,
    views             INTEGER,
    stego_flag        TEXT DEFAULT 'not_checked',
    platform_data     TEXT DEFAULT '{}',          -- JSON text
    synced_at         INTEGER,                    -- Unix ms; NULL = not yet synced
    created_at        INTEGER NOT NULL DEFAULT (unixepoch('now') * 1000)
);

CREATE INDEX IF NOT EXISTS idx_local_obs_platform_author
    ON local_observations (platform, platform_author_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_local_obs_synced
    ON local_observations (synced_at)
    WHERE synced_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_local_obs_time
    ON local_observations (observed_at DESC);

-- local_bot_scores: locally computed bot/coordination scores.
-- Pushed from server during sync; also computed locally in Tier 1 mode.
CREATE TABLE IF NOT EXISTS local_bot_scores (
    score_id          TEXT NOT NULL PRIMARY KEY,
    platform_author_id TEXT NOT NULL,             -- HMAC-pseudonymized
    platform          TEXT NOT NULL,
    bot_score         REAL NOT NULL,              -- 0.0–1.0
    coordination_score REAL,
    computed_at       INTEGER NOT NULL,           -- Unix ms
    model_version     TEXT,
    source            TEXT NOT NULL              -- 'local' | 'server_push'
        CHECK (source IN ('local', 'server_push')),
    expires_at        INTEGER                    -- Unix ms TTL for cache invalidation
);

CREATE INDEX IF NOT EXISTS idx_local_bot_scores_author
    ON local_bot_scores (platform_author_id, platform);

-- local_campaign_alerts: campaign alerts pushed down from server to extension.
-- The extension displays these as in-browser alerts to the user.
CREATE TABLE IF NOT EXISTS local_campaign_alerts (
    alert_id          TEXT NOT NULL PRIMARY KEY,
    campaign_id       TEXT NOT NULL,             -- server-side campaign UUID
    received_at       INTEGER NOT NULL,          -- Unix ms
    severity          TEXT NOT NULL              -- 'low' | 'medium' | 'high' | 'critical'
        CHECK (severity IN ('low','medium','high','critical')),
    status            TEXT NOT NULL DEFAULT 'detected',
    platform          TEXT NOT NULL,
    narrative_summary TEXT,                      -- publishable summary (no pseudonymized IDs)
    coordination_score REAL,
    dismissed         INTEGER DEFAULT 0,         -- SQLite bool; user dismissed this alert
    dismissed_at      INTEGER
);

CREATE INDEX IF NOT EXISTS idx_local_alerts_received
    ON local_campaign_alerts (received_at DESC);
CREATE INDEX IF NOT EXISTS idx_local_alerts_active
    ON local_campaign_alerts (dismissed, received_at DESC)
    WHERE dismissed = 0;

-- hmac_key_metadata: metadata about local HMAC key versions.
-- The key material itself is stored in the browser's crypto.subtle / IndexedDB KeyStore,
-- NOT in SQLite. This table only stores non-sensitive metadata.
CREATE TABLE IF NOT EXISTS hmac_key_metadata (
    key_version       TEXT NOT NULL PRIMARY KEY,  -- e.g., '2026-Q1'
    created_at        INTEGER NOT NULL,            -- Unix ms
    rotated_at        INTEGER,                     -- Unix ms; NULL if current
    expires_at        INTEGER,                     -- Unix ms; NULL if current
    active            INTEGER NOT NULL DEFAULT 1,  -- SQLite bool
    observations_count INTEGER DEFAULT 0,          -- how many obs pseudonymized with this key
    -- Indicates whether all obs under this key have been re-pseudonymized
    -- (set to 1 after a key rotation migration completes)
    migration_complete INTEGER DEFAULT 0
);
```

### 4.4 Pruning

The SQLite Worker runs a pruning job when:

- The OPFS database approaches 400MB (aggressive pruning kicks in at 450MB, hard cap 500MB).
- A configurable retention period elapses (user-selectable: 7/14/30/60/90 days; default 30 days).

```sql
-- Retention prune: delete observations older than the configured retention window.
-- $1 = cutoff timestamp in Unix ms (now() - retention_days * 86400000)
DELETE FROM local_observations WHERE observed_at < $1;
DELETE FROM local_bot_scores WHERE computed_at < $1;
DELETE FROM local_campaign_alerts WHERE received_at < $1;

-- Size-based prune: delete oldest 10% of observations when approaching limit.
-- Runs AFTER retention prune if database is still >400MB.
DELETE FROM local_observations
WHERE observation_id IN (
    SELECT observation_id FROM local_observations
    ORDER BY observed_at ASC
    LIMIT (SELECT CAST(COUNT(*) * 0.1 AS INTEGER) FROM local_observations)
);
```

---

## 5. Drizzle ORM Patterns

### 5.1 Toolchain

| Tool                 | Role                                                                            |
| -------------------- | ------------------------------------------------------------------------------- |
| `drizzle-orm`        | Query builder and type-safe query execution                                     |
| `drizzle-kit`        | Schema diffing and migration file generation                                    |
| `drizzle-kit studio` | Local schema browser (dev only)                                                 |
| `pg` (node-postgres) | Database driver; never use `pg-pool` directly — use Drizzle's pooled connection |

### 5.2 Migration Workflow

```bash
# 1. Edit schema files in src/infrastructure/database/schema/
#    Add, modify, or remove table definitions.

# 2. Generate a new migration file from the schema diff.
#    drizzle-kit compares current schema to the last applied snapshot.
npx drizzle-kit generate --config=drizzle.config.ts

# 3. REVIEW the generated SQL migration file before applying.
#    The file lives in src/infrastructure/database/migrations/
#    Verify: no unexpected DROP TABLE, no column type changes that lose data,
#    no index drops that would kill an active query plan.

# 4. Apply to the local dev database.
npx drizzle-kit migrate --config=drizzle.config.ts

# 5. Run the test suite against the migrated schema.
npm run test:integration

# 6. Apply to staging. Never apply directly to production.
DATABASE_URL=$STAGING_DATABASE_URL npx drizzle-kit migrate

# 7. Smoke-test staging. Only then apply to production with the same command.
DATABASE_URL=$PRODUCTION_DATABASE_URL npx drizzle-kit migrate
```

**drizzle.config.ts**:

```typescript
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/infrastructure/database/schema/*.schema.ts',
  out: './src/infrastructure/database/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  // Verbose logging shows exact SQL before applying
  verbose: true,
  // Strict mode requires explicit confirmation before destructive operations
  strict: true,
});
```

### 5.3 TimescaleDB-Specific DDL in Migrations

Drizzle-kit generates standard DDL. TimescaleDB-specific DDL (hypertable creation, compression policies, retention policies, continuous aggregates) cannot be expressed in the Drizzle schema DSL and must be written as raw SQL within the migration file itself.

**Pattern**: After `drizzle-kit generate` creates the migration file, open it and append the TimescaleDB DDL at the end of the `up` function. Never modify the Drizzle-generated table DDL; only append.

```typescript
// Example migration file: 0001_create_observations.ts
import { sql } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';

export async function up(db: PostgresJsDatabase): Promise<void> {
  // --- Drizzle-generated DDL (do not edit) ---
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "observations" (
      "observation_id" uuid DEFAULT gen_random_uuid() NOT NULL,
      "observed_at" timestamptz NOT NULL,
      -- ... (full column list omitted for brevity; generated by drizzle-kit) ...
      "dp_epsilon" real NOT NULL,
      PRIMARY KEY ("observation_id", "observed_at")
    )
  `);

  // --- TimescaleDB DDL (manually appended) ---
  // Must run BEFORE creating indexes on the hypertable.
  await db.execute(sql`
    SELECT create_hypertable(
      'observations',
      by_range('observed_at', INTERVAL '7 days'),
      if_not_exists => TRUE
    )
  `);

  // Compression and retention policies: applied in a separate Stage 2 migration,
  // not here. See migrations/0010_enable_compression.ts.
}

export async function down(db: PostgresJsDatabase): Promise<void> {
  // IMPORTANT: TimescaleDB hypertables cannot be dropped with DROP TABLE IF EXISTS
  // without first removing the hypertable designation. In practice, rollback of
  // hypertable creation in production is never performed — it is irreversible at scale.
  // The down migration is provided for CI test database cleanup only.
  await db.execute(sql`DROP TABLE IF EXISTS observations CASCADE`);
}
```

### 5.4 Chunk Interval Changes

Chunk interval cannot be changed on an existing hypertable retroactively. To change the chunk interval for new chunks only:

```sql
-- Changes only affect new chunks; existing chunks retain their original interval.
SELECT set_chunk_time_interval('observations', INTERVAL '14 days');
```

To reshape existing chunks (e.g., merging small chunks), use `timescaledb_move_chunk` or export-and-reimport. This is a maintenance operation that should never be performed under production load.

### 5.5 Rollback Rule

**Never run a migration against production without a tested rollback.**

Before applying any migration to production:

1. Apply the migration to a production-equivalent staging environment.
2. Verify the application operates correctly against the migrated schema for at minimum 30 minutes.
3. Document the rollback steps (the `down` migration SQL, plus any manual steps for TimescaleDB DDL reversal).
4. Have the rollback SQL ready to execute within 5 minutes of a production problem.
5. Never run a migration during peak ingestion hours (coordinate with the operations schedule).

---

## 6. Retention Policy

### 6.1 Table-by-Table Retention Schedule

All periods are from ADR-014 and are legally documented with their legal basis.

| Table                    | Data type                                         | Retention period                       | Legal basis                                                         | Enforcement mechanism                                               |
| ------------------------ | ------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `events_log.raw_payload` | Raw submission payload                            | 72 hours                               | Art. 5(1)(c) data minimisation                                      | Nightly UPDATE: set `raw_payload = NULL` on rows > 72h              |
| `events_log` (metadata)  | Event metadata without payload                    | 12 months                              | Art. 6(1)(f) legitimate interest (audit)                            | TimescaleDB `add_retention_policy('events_log', '12 months')`       |
| `observations`           | Pseudonymized observations                        | 12 months                              | Art. 6(1)(f) legitimate interest (12-month election cycle lookback) | TimescaleDB `add_retention_policy('observations', '12 months')`     |
| `campaign_observations`  | Observation-campaign junctions                    | 12 months (cascades with observations) | Same as observations                                                | Cascade delete via `campaign_observations.observation_id` reference |
| `embeddings`             | DP-noised text embeddings                         | 12 months                              | Same as observations (derived data)                                 | Cascade delete when parent observation deleted                      |
| `accounts`               | Account profiles and scores                       | 12 months from `last_updated_at`       | Same as observations                                                | Nightly scheduled deletion job                                      |
| `edges`                  | Coordination graph edges                          | 12 months from `created_at`            | Same as observations                                                | Nightly scheduled deletion job                                      |
| `media_fingerprints`     | Perceptual hashes, CLIP embeddings                | 12 months                              | Same as observations                                                | Cascade delete with observation                                     |
| `campaigns`              | Campaign objects (aggregate stats only after 12m) | 36 months                              | Art. 89 public interest research                                    | Scheduled review job at 36 months                                   |
| `deletion_log`           | GDPR erasure audit records                        | 36 months                              | Art. 5(2) accountability                                            | Write-protected; no application-layer deletion                      |
| `guardian_votes`         | Analyst quorum records                            | 36 months                              | Art. 5(2) accountability                                            | Same as deletion_log                                                |
| `collectors` (active)    | Contributor profiles                              | 12 months from last contribution       | Art. 6(1)(f) legitimate interest                                    | Soft-delete when inactive 12 months; hard-delete after GDPR cascade |
| `selector_configs`       | Adapter selector versions                         | Indefinite (operational record)        | Operational necessity                                               | No automated deletion; manual archival                              |
| `model_versions`         | ML model weight registry                          | Indefinite (audit trail)               | Accountability, research reproducibility                            | No automated deletion; manual archival                              |
| `hmac_key_metadata`      | Key version records (not key material)            | Until superseded + 30 days             | Key management                                                      | Automated expiry in key management service                          |

### 6.2 TimescaleDB `drop_chunks` Policy Configuration

```sql
-- Verify active retention policies:
SELECT * FROM timescaledb_information.jobs
WHERE application_name ILIKE '%retention%';

-- Verify a policy is configured correctly:
SELECT
    hypertable_name,
    drop_after,
    schedule_interval
FROM timescaledb_information.jobs j
JOIN timescaledb_information.chunks c ON true
WHERE j.application_name = 'Retention Policy'
LIMIT 10;

-- Manual chunk inspection (before retention policy drops them):
SELECT
    chunk_name,
    range_start,
    range_end,
    pg_size_pretty(total_bytes) AS total_size,
    is_compressed
FROM timescaledb_information.chunks
WHERE hypertable_name = 'observations'
ORDER BY range_start DESC;
```

### 6.3 Indefinite Retention (Legal / Audit)

The following data is **never automatically deleted** and is protected against application-layer deletion:

- `deletion_log` — GDPR erasure audit trail (36-month minimum; kept indefinitely in practice).
- `guardian_votes` — Analyst quorum decisions for confirmed campaigns (36-month minimum).
- `model_versions` — ML model checkpoint registry (indefinite; required for research reproducibility).
- `selector_configs` — Platform adapter selector history (indefinite; operational reference).
- Aggregate campaign statistics in `campaigns` (counts, confidence scores, narrative summaries) — retained for 36 months even after individual observations are deleted.

These tables have no application-level delete paths. Infrastructure-level access control (PostgreSQL role with no DELETE privilege on these tables) enforces this.

### 6.4 Retention and GDPR Erasure Interaction

GDPR Art. 17 requests **preempt** the standard retention schedule. An erasure request must complete hard-delete within 30 days (Art. 12(3)), even if the standard retention period has not expired.

Exception: where a regulatory hold (pending legal proceedings) is in effect, hard-delete is paused at the soft-delete stage. The collector is notified of the reason. Hard-delete resumes when the hold is lifted.

Retention policy jobs check `deleted_at IS NOT NULL` before operating; soft-deleted records are skipped by retention jobs and handled via the GDPR cascade instead.

---

## 7. GDPR Deletion Cascade

### 7.1 Trigger Conditions

| Trigger                    | Who initiates            | Timing                                                   |
| -------------------------- | ------------------------ | -------------------------------------------------------- |
| DSAR Art. 17 request       | Collector (data subject) | Must complete within 30 days                             |
| Retention policy expiry    | Nightly retention job    | Automatic; runs on schedule                              |
| Collector account deletion | Collector self-service   | Immediate soft-delete; hard-delete within 24h if no hold |
| Regulatory hold expiry     | Operations / Legal       | After hold confirmation is lifted                        |

### 7.2 Step-by-Step Cascade

Execute in this exact order. Each step must complete before the next begins. Wrap steps 1–5 in a database transaction where possible; step 6 (campaign update) may run outside the transaction as it is additive-only.

```sql
-- Prerequisites:
--   $collector_id = UUID of the collector being erased
--   $deletion_reason = 'gdpr_art17' | 'retention_policy' | etc.
--   $request_ref = DSAR ticket reference

-- Step 1: Soft-delete — mark all records as deleted.
-- This immediately stops them from being served to any API consumer.
BEGIN;

UPDATE observations
SET deleted_at = now(), deletion_reason = $deletion_reason
WHERE first_collector_id = $collector_id
  AND deleted_at IS NULL;

UPDATE accounts
SET deleted_at = now(), deletion_reason = $deletion_reason
WHERE account_id IN (
    SELECT DISTINCT platform_author_id
    FROM observations
    WHERE first_collector_id = $collector_id
)
AND deleted_at IS NULL;

UPDATE collectors
SET deleted_at = now(), deletion_reason = $deletion_reason
WHERE collector_id = $collector_id;

COMMIT;

-- Step 2: Regulatory hold check (application layer, not SQL).
-- If hold_check() returns true, pause here.
-- Write a deletion_log entry with regulatory_hold_applied = true.
-- Resume when hold is lifted (re-enter at Step 3).

-- Step 3: Hard-delete child records in dependency order.
BEGIN;

-- 3a. Remove DP-noised embeddings (no analytical value without observation context)
DELETE FROM embeddings
WHERE observation_id IN (
    SELECT observation_id FROM observations
    WHERE first_collector_id = $collector_id
);

-- 3b. Remove media fingerprints and CLIP embeddings
DELETE FROM media_fingerprints
WHERE observation_id IN (
    SELECT observation_id FROM observations
    WHERE first_collector_id = $collector_id
);

-- 3c. Remove coordination graph edges where this collector's observations are endpoints
DELETE FROM edges
WHERE source_id IN (
    SELECT observation_id FROM observations WHERE first_collector_id = $collector_id
)
OR target_id IN (
    SELECT observation_id FROM observations WHERE first_collector_id = $collector_id
);

-- 3d. Remove campaign_observations junction rows
DELETE FROM campaign_observations
WHERE observation_id IN (
    SELECT observation_id FROM observations WHERE first_collector_id = $collector_id
);

-- 3e. Hard-delete the observations themselves
DELETE FROM observations
WHERE first_collector_id = $collector_id;

-- 3f. Hard-delete the collector profile (only if observation_count has reached 0
--     and no other observations reference this collector as first_collector_id)
DELETE FROM collectors
WHERE collector_id = $collector_id;

-- 3g. For events_log: NULL the raw_payload (it was already NULLed after 72h in most cases),
--     retain the event metadata row for audit purposes.
UPDATE events_log
SET raw_payload = NULL
WHERE collector_id = $collector_id
  AND raw_payload IS NOT NULL;

-- Note: events_log rows themselves are NOT deleted; event metadata is the audit trail.

COMMIT;

-- Step 4: Campaign supersession update (outside the main transaction — additive only).
-- For each campaign that referenced the deleted observations:
--   - Decrement observation_count by the number of deleted observations.
--   - The campaign aggregate statistics (confidence scores, narrative summaries,
--     temporal extent) are retained. Only the count decrements.
--   - If campaign.observation_count reaches 0, mark campaign as 'archived'.
UPDATE campaigns c
SET
    observation_count = GREATEST(0,
        observation_count - (
            SELECT COUNT(*) FROM campaign_observations co_deleted
            WHERE co_deleted.campaign_id = c.campaign_id
              AND co_deleted.observation_id IN (
                  -- IDs that were just deleted; pass as array parameter
                  SELECT unnest($deleted_observation_ids::uuid[])
              )
        )
    ),
    updated_at = now()
WHERE campaign_id IN (
    SELECT DISTINCT campaign_id FROM campaign_observations
    WHERE observation_id IN (
        SELECT unnest($deleted_observation_ids::uuid[])
    )
);

-- Archive campaigns that now have zero supporting observations.
UPDATE campaigns
SET status = 'archived', updated_at = now()
WHERE observation_count = 0
  AND status NOT IN ('archived', 'retracted');

-- Step 5: Redis cache invalidation (application layer).
-- DEL all keys matching the deleted collector's pseudonymized identifiers.
-- Pattern: score:{platform}:{pseudonym_id}, session:{session_id}
-- This is performed in the NestJS service, not in SQL.

-- Step 6: Write the audit record.
INSERT INTO deletion_log (
    deletion_type,
    collector_hash,
    tables_affected,
    observations_deleted,
    embeddings_deleted,
    edges_deleted,
    media_fingerprints_deleted,
    campaign_observations_removed,
    campaigns_updated,
    triggered_by,
    request_reference,
    completed_at
) VALUES (
    $deletion_reason,
    (SELECT collector_hash FROM collectors WHERE collector_id = $collector_id),
    ARRAY['observations','embeddings','edges','media_fingerprints','campaign_observations','collectors'],
    $observations_deleted_count,
    $embeddings_deleted_count,
    $edges_deleted_count,
    $media_fingerprints_deleted_count,
    $campaign_observations_removed_count,
    $campaigns_updated_count,
    $triggered_by,
    $request_ref,
    now()
);
```

### 7.3 The `dp_epsilon NOT NULL` Constraint Meaning

Every row in the `observations` table carries a `dp_epsilon REAL NOT NULL` column. This constraint enforces a core privacy invariant: **no observation may be stored without a documented differential privacy budget**. `dp_epsilon` records the epsilon parameter of the Gaussian (or Laplace) mechanism applied to the text features (text_excerpt, embedding) before they were stored. A value of `dp_epsilon = 0.5` means the stored data has (0.5)-DP applied; lower epsilon = stronger privacy guarantee.

The constraint serves two purposes:

1. **Architectural gate**: An attempt to insert an observation without DP noise fails at the database constraint level, not just at the application validation layer. This prevents accidental insertion of raw text into the server database.
2. **Audit evidence**: The `dp_epsilon` value is permanent metadata that can be produced during regulatory review to demonstrate that each stored record was processed with a quantified privacy budget.

---

## 8. Privacy Invariant as CI Test

### 8.1 SQL Verification Query

This query is the authoritative test for the `dp_epsilon` privacy invariant. It must return zero rows on every CI run. Any non-zero result blocks the merge.

```sql
-- Privacy invariant: no observation stored without documented privacy budget.
-- Expected result: 0 rows.
SELECT COUNT(*) AS invariant_violations
FROM observations
WHERE dp_epsilon IS NULL;

-- Companion: no embedding stored without documented DP metadata.
SELECT COUNT(*) AS embedding_invariant_violations
FROM embeddings
WHERE dp_epsilon IS NULL;
```

### 8.2 GitHub Actions Integration

The test runs against a test PostgreSQL instance populated from the current migration set. It blocks merges to protected branches on failure.

**`.github/workflows/privacy-invariant.yml`**:

```yaml
name: Privacy Invariant CI

on:
  pull_request:
    branches: [main, develop]
  push:
    branches: [main]

jobs:
  privacy-invariant:
    name: Privacy Invariant Verification
    runs-on: ubuntu-latest

    services:
      postgres:
        image: timescale/timescaledb-ha:pg16-latest
        env:
          POSTGRES_DB: dissipate_test
          POSTGRES_USER: dissipate
          POSTGRES_PASSWORD: dissipate_test_password
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U dissipate -d dissipate_test"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    env:
      DATABASE_URL: postgresql://dissipate:dissipate_test_password@localhost:5432/dissipate_test

    steps:
      - uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Install dependencies
        run: npm ci

      - name: Install PostgreSQL extensions
        run: |
          psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"
          psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS vector;"
          psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS pg_trgm;"
          psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;"

      - name: Apply migrations
        run: npx drizzle-kit migrate --config=drizzle.config.ts

      - name: Seed test data (includes intentional invariant-compliant rows)
        run: npm run db:seed:test

      - name: Assert dp_epsilon NOT NULL on all observations
        run: |
          VIOLATIONS=$(psql $DATABASE_URL -t -c \
            "SELECT COUNT(*) FROM observations WHERE dp_epsilon IS NULL;" | tr -d ' ')
          echo "dp_epsilon violations: $VIOLATIONS"
          if [ "$VIOLATIONS" -ne "0" ]; then
            echo "PRIVACY INVARIANT VIOLATION: $VIOLATIONS observations without dp_epsilon"
            exit 1
          fi

      - name: Assert dp_epsilon NOT NULL on all embeddings
        run: |
          VIOLATIONS=$(psql $DATABASE_URL -t -c \
            "SELECT COUNT(*) FROM embeddings WHERE dp_epsilon IS NULL;" | tr -d ' ')
          echo "embedding dp_epsilon violations: $VIOLATIONS"
          if [ "$VIOLATIONS" -ne "0" ]; then
            echo "PRIVACY INVARIANT VIOLATION: $VIOLATIONS embeddings without dp_epsilon"
            exit 1
          fi

      - name: Assert no API endpoint leaks raw text
        run: npm run test:privacy:no-raw-text

      - name: Assert no API endpoint leaks un-noised embeddings
        run: npm run test:privacy:no-raw-embeddings

      - name: Assert no API endpoint leaks HMAC keys
        run: npm run test:privacy:no-hmac-keys

      - name: Assert pseudonymized identifiers on all API responses
        run: npm run test:privacy:pseudonymized-ids
```

### 8.3 Invariant Enforcement Layers

The `dp_epsilon NOT NULL` invariant is enforced at three layers, not one:

| Layer       | Mechanism                                                                                | Failure mode if bypassed                         |
| ----------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Application | NestJS ValidationPipe on `IngestObservationDto` rejects submissions without `dp_epsilon` | Runtime 400 error before DB write                |
| Database    | `dp_epsilon REAL NOT NULL` column constraint on `observations`                           | SQL constraint violation; transaction rolls back |
| CI          | GitHub Actions query asserts zero violations on every PR                                 | PR cannot merge; blocks deployment               |

All three layers must be present. The database constraint is the authoritative fallback; it cannot be bypassed by application code changes alone.

---

## 9. Backup & Recovery

### 9.1 Backup Schedule

| Backup type                                | Frequency                 | Retention              | Tool                                                                |
| ------------------------------------------ | ------------------------- | ---------------------- | ------------------------------------------------------------------- |
| Full logical backup                        | Daily at 02:00 UTC        | 30 days (rolling)      | `pg_dump --format=custom`                                           |
| Continuous WAL archiving                   | Continuous                | 7 days of WAL segments | `wal-g` or `pgBackRest`                                             |
| TimescaleDB continuous aggregate snapshots | Daily (after full backup) | 30 days                | `pg_dump --schema=_timescaledb_cache` + materialized view snapshots |
| PITR-capable base backup                   | Weekly                    | 4 weeks                | `pg_basebackup` (full cluster backup)                               |

All backups are encrypted with AES-256-GCM before storage. The encryption key is stored separately from the backup (in KMS, not co-located with the backup files). Backups are stored in a separate cloud region from the primary database.

### 9.2 Point-in-Time Recovery Window

The combination of weekly base backups + continuous WAL archiving provides a **7-day PITR window**. This means any point in the last 7 days can be restored to within the WAL flush interval (typically < 1 second of the target time for high-volume databases).

PITR recovery procedure:

1. Restore the most recent `pg_basebackup` to a new PostgreSQL instance.
2. Configure `recovery.conf` (PostgreSQL 12) or `postgresql.conf` (PostgreSQL 13+) with `restore_command` pointing to the WAL archive.
3. Set `recovery_target_time` to the desired point.
4. Start PostgreSQL; it replays WAL until `recovery_target_time`.
5. Verify data integrity: row counts, TimescaleDB chunk metadata, pgvector index status.
6. Promote the instance to read-write only after validation.

### 9.3 Backup Validation

**Restore drill schedule**: Monthly. A full restore is performed to a separate isolated instance, and the following checks run automatically:

```bash
# 1. Schema integrity: all tables exist, all hypertables are registered
psql $RESTORE_URL -c "\dt" | grep -c "observations\|events_log\|campaigns\|collectors"

# 2. Row counts are plausible (not zero, not impossibly large)
psql $RESTORE_URL -c "SELECT hypertable_name, approximate_row_count(hypertable_name)
  FROM timescaledb_information.hypertables;"

# 3. pgvector indexes are present and valid
psql $RESTORE_URL -c "\d embeddings" | grep hnsw

# 4. Privacy invariant holds on restored data
psql $RESTORE_URL -c "SELECT COUNT(*) FROM observations WHERE dp_epsilon IS NULL;"
# Expected: 0

# 5. No data from after the backup time exists (PITR accuracy check)
psql $RESTORE_URL -c "SELECT MAX(created_at) FROM observations;"
```

Restore drills are logged with their outcome (pass/fail) and retained as operational evidence.

---

## 10. Scaling Path

### 10.1 Stage 1: MVP (< 1K users, < 100K events/day)

**Infrastructure**: Single PostgreSQL 16 + TimescaleDB node. Single Redis instance. No compression yet.

**Data layer configuration**:

- `observations`: 7-day chunks, no compression, no continuous aggregates.
- `events_log`: 1-day chunks, no compression.
- `embeddings`: pgvector HNSW index with `m=16, ef_construction=128` (lighter build time).
- All tables on one node; no read replica.
- Nightly `pg_dump` + continuous WAL archiving.

### 10.2 Stage 2: Growth (1K–500K users, 100K–50M events/day)

**Triggers for Stage 2 activation**:

- WAL write rate sustains > 50MB/s.
- `observations` table exceeds 500M rows.
- Dashboard query p95 latency exceeds 2 seconds.

**Data layer changes**:

```sql
-- Enable compression (after validating compress_after >= 2x chunk interval).
ALTER TABLE observations SET (
  timescaledb.compress,
  timescaledb.compress_segmentby = 'platform',
  timescaledb.compress_orderby = 'observed_at DESC'
);
SELECT add_compression_policy('observations', INTERVAL '14 days');

ALTER TABLE events_log SET (
  timescaledb.compress,
  timescaledb.compress_segmentby = 'platform',
  timescaledb.compress_orderby = 'received_at DESC'
);
SELECT add_compression_policy('events_log', INTERVAL '2 days');

-- Continuous aggregates for dashboard queries (5–35x speedup per ADR-002).
CREATE MATERIALIZED VIEW campaign_activity_hourly
WITH (timescaledb.continuous) AS
SELECT
  time_bucket('1 hour', observed_at) AS bucket,
  platform,
  obs_type,
  COUNT(*) AS observation_count,
  COUNT(DISTINCT platform_author_id) AS unique_authors
FROM observations
WHERE deleted_at IS NULL
GROUP BY bucket, platform, obs_type
WITH NO DATA;

SELECT add_continuous_aggregate_policy('campaign_activity_hourly',
  start_offset => INTERVAL '3 days',
  end_offset   => INTERVAL '1 hour',
  schedule_interval => INTERVAL '1 hour'
);
```

**Redis**: Upgrade to Redis Sentinel (3-node: 1 primary, 2 replicas, 3 sentinels). No cluster mode yet — Socket.IO adapter compatibility is simpler with Sentinel.

**Read replica**: Add a PostgreSQL streaming replica for analytics workloads. Route all Dashboard queries, report generation, and HNSW index rebuilds to the replica. Write path remains on primary.

### 10.3 Stage 3: Scale (500K+ users, 50M+ events/day)

**Triggers for Stage 3 activation**:

- Primary node CPU sustains > 80% on write workload alone.
- `observations` table approaches 10B rows (TimescaleDB single-node ceiling).
- HNSW p95 ANN latency exceeds 200ms (Qdrant migration trigger per ADR-003).

**Citus sharding**:

```sql
-- Install Citus extension on all nodes in the cluster.
CREATE EXTENSION IF NOT EXISTS citus;

-- Designate the current node as the Citus coordinator.
-- Worker nodes are added separately via Citus cluster management.

-- Shard observations and events_log by platform (distribution key).
-- This ensures platform-scoped queries hit a single shard; cross-platform
-- queries fan out across shards and are aggregated by the coordinator.
SELECT create_distributed_table('observations', 'platform');
SELECT create_distributed_table('events_log', 'platform');

-- Reference tables (small, infrequently changing) are replicated to all shards.
SELECT create_reference_table('campaigns');
SELECT create_reference_table('collectors');
SELECT create_reference_table('selector_configs');
SELECT create_reference_table('model_versions');
```

**Qdrant migration** (when embedding count exceeds 10M or p95 ANN latency exceeds 200ms):

1. Stand up Qdrant service in the `data` Kubernetes namespace.
2. Create a Qdrant collection: `observations_embeddings`, HNSW `m=24, ef_construction=200`, cosine metric, 384-dim.
3. Run the migration pipeline: export embeddings table rows in batches of 10K; upsert into Qdrant with `observation_id` as the point ID and `{platform, observed_at, model_name}` as payload.
4. Dual-write to both pgvector and Qdrant for 72 hours. Compare ANN results; acceptable divergence < 5% of top-10 results.
5. Switch all ANN query paths to Qdrant client (`@qdrant/js-client-rest`).
6. Drop pgvector HNSW indexes; retain `embedding` column for backup/fallback.

### 10.4 Redis: What it Stores and Why Loss is Safe

Redis in Dissipate stores **only ephemeral operational state**, not durable business data:

| Use case                    | Data structure                              | TTL                      | Loss consequence                                                           |
| --------------------------- | ------------------------------------------- | ------------------------ | -------------------------------------------------------------------------- |
| Score cache                 | `HASH score:{platform}:{pseudonym_id}`      | 1 hour                   | Scores recomputed from PostgreSQL on next request; 1-request latency spike |
| Rate limiting               | `SORTED SET ratelimit:{api_key}`            | Per-window (60s)         | Rate limit temporarily unenforced; harmless for brief period               |
| Feature extraction dedup    | `SET processed:{event_id}`                  | 24 hours                 | Risk of processing some events twice; idempotent writes handle this        |
| **Socket.IO adapter state** | Internal `socket.io-redis` adapter channels | Adapter-managed (no TTL) | Active WebSocket connections disconnected; clients reconnect automatically |

**Redis is NOT used for**:

- Business data (observations, campaigns, collector profiles) — all in PostgreSQL.
- Message routing — all in RabbitMQ.
- Session persistence — sessions are JWT-based; Redis session strings are a cache only.

Redis can be lost entirely and all business data remains intact in PostgreSQL. The only user-visible effect is that active WebSocket connections are dropped and clients must reconnect (handled by Socket.IO client auto-reconnect). This means Redis does not require PITR backup, multi-region replication, or the same durability posture as PostgreSQL.

**Socket.IO adapter specifics**: The `@socket.io/redis-adapter` uses Redis pub/sub channels and hash keys prefixed `socket.io#`. These channels carry WebSocket room membership and broadcast routing state. They are entirely ephemeral: room membership is re-established when clients reconnect after a Redis restart. No CIB detection logic, no observation data, and no personally identifiable information ever passes through the Socket.IO Redis adapter channels.

---

## 11. Query Patterns

All latency estimates assume Stage 2 infrastructure: 100M rows in `observations`, TimescaleDB compression enabled, appropriate indexes in place. Queries are annotated with which indexes they hit.

| Component                          | Query description                                 | Table(s)                                          | Indexes used                                     | Expected p95 latency |
| ---------------------------------- | ------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------ | -------------------- |
| Deduplication Worker               | Lookup by (platform, platform_post_id) for UPSERT | `observations`                                    | `uq_observations_platform_post` (unique B-tree)  | < 2ms                |
| Graph Edge Worker                  | Fetch observations by author in time window       | `observations`                                    | `idx_obs_author_time` (B-tree composite)         | < 10ms               |
| Co-tweet Detection                 | Find observations matching text_hash exactly      | `observations`                                    | `idx_obs_text_hash` (hash index)                 | < 2ms                |
| Cascade Analysis                   | Walk cascade tree from root                       | `observations`                                    | `idx_obs_cascade_root`, `idx_obs_reply_to`       | < 30ms (depth 3)     |
| Hashtag co-post                    | Find observations with overlapping hashtag arrays | `observations`                                    | `idx_obs_hashtags` (GIN array containment)       | < 50ms               |
| Semantic clustering                | ANN search: top-K similar embeddings              | `embeddings`                                      | `idx_embeddings_hnsw` (HNSW cosine)              | < 100ms              |
| Visual co-media                    | ANN search: CLIP similarity for images            | `media_fingerprints`                              | `idx_media_clip_emb` (HNSW cosine)               | < 80ms               |
| Cross-platform identity            | Profile embedding similarity                      | `accounts`                                        | `idx_accounts_profile_emb` (HNSW cosine)         | < 50ms               |
| Dashboard: active campaigns        | List confirmed/under_review campaigns             | `campaigns`                                       | `idx_campaigns_status` (B-tree)                  | < 5ms                |
| Dashboard: campaign timeline       | Hourly activity for a campaign                    | `campaign_activity_hourly` (continuous aggregate) | TimescaleDB chunk scan                           | < 20ms               |
| Trust Scoring Worker               | Collector lookup and trust update                 | `collectors`                                      | `idx_collectors_trust`, primary key              | < 5ms                |
| Ingestion dedup check              | Event payload hash dedup                          | `events_log`                                      | `idx_events_payload_hash` (hash index)           | < 2ms                |
| Campaign Consolidation             | Extract coordination graph for campaign           | `edges`                                           | `idx_edges_campaign_source` (B-tree)             | < 100ms              |
| Stego triage queue                 | Find observations pending stego check             | `observations`                                    | `idx_obs_stego` (partial B-tree)                 | < 10ms               |
| GDPR cascade: find observations    | All observations by collector_id                  | `observations`                                    | `idx_obs_collector` (B-tree, first_collector_id) | < 100ms              |
| Retention job: find expired chunks | Time-range chunk metadata                         | `timescaledb_information.chunks`                  | TimescaleDB catalog                              | < 50ms               |

---

## 12. Dependencies

### 12.1 Dependency Position

The Data Layer is the **foundation layer** with no upstream component dependencies. It produces persistent state; it does not consume state from any other Dissipate component.

```
                    ┌─────────────────────────────────────────┐
                    │           DATA LAYER                    │
                    │  PostgreSQL + TimescaleDB               │
                    │  pgvector (HNSW)                        │
                    │  Redis (Socket.IO adapter only)         │
                    │  SQLite WASM (extension)                │
                    └────────────────┬────────────────────────┘
                                     │ all components read/write here
             ┌───────────────────────┼───────────────────────┐
             ▼                       ▼                       ▼
    Ingestion Pipeline       Analysis Engine         Campaign Manager
    (writes observations,    (reads observations,    (reads/writes campaigns,
     events_log, edges)      writes embeddings,       guardian_votes,
                             edges, accounts)         campaign_observations)
             │                       │                       │
             ▼                       ▼                       ▼
       ML Workers              Dashboard API           Community Module
    (reads observations,    (reads campaigns,        (reads collectors,
     writes model scores,    embeddings, events)      writes trust scores)
     model_versions)
             │
             ▼
      Extension Sync
    (reads selector_configs,
     model_versions;
     writes via Ingestion)
```

### 12.2 External Infrastructure Dependencies

| Dependency  | Version | Purpose                                                     | Failure mode                                                                       |
| ----------- | ------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| PostgreSQL  | 16      | Relational storage engine                                   | All writes fail; reads fail                                                        |
| TimescaleDB | 2.21+   | Hypertable partitioning, compression, continuous aggregates | Hypertable queries fail; falls back to plain PostgreSQL table scan (degraded)      |
| pgvector    | 0.7.0+  | Vector similarity search (ANN)                              | HNSW queries fail; semantic clustering unavailable                                 |
| pg_trgm     | bundled | Trigram text similarity                                     | Fuzzy text search unavailable                                                      |
| Redis       | 7.x     | Socket.IO adapter; score cache; rate limiting               | WebSocket broadcasts fall back to in-process; cache misses hit PostgreSQL directly |
| wa-sqlite   | 0.9.x   | SQLite WASM in browser extension                            | Extension local storage unavailable; Tier 1 mode disabled                          |

### 12.3 Consumer Components (All Upstream of Data Layer)

Every Dissipate component is a consumer of the Data Layer:

| Component               | Primary tables consumed                               | Primary tables written                     |
| ----------------------- | ----------------------------------------------------- | ------------------------------------------ |
| Ingestion Pipeline      | `events_log`, `observations`, `collectors`            | `events_log`, `observations`, `collectors` |
| Deduplication Worker    | `observations`                                        | `observations` (UPSERT)                    |
| Graph Edge Worker       | `observations`, `accounts`                            | `edges`                                    |
| ML Scoring Worker       | `observations`, `accounts`, `model_versions`          | `accounts`, `model_versions`               |
| Campaign Consolidation  | `observations`, `edges`, `accounts`                   | `campaigns`, `campaign_observations`       |
| Guardian / Review       | `campaigns`, `guardian_votes`                         | `guardian_votes`, `campaigns`              |
| GDPR Service            | All tables                                            | `deletion_log`                             |
| Dashboard API           | `campaigns`, `campaign_activity_hourly`, `events_log` | None (read-only)                           |
| Global View API         | `campaigns`, `embeddings`                             | None (read-only)                           |
| Selector Config Service | `selector_configs`                                    | `selector_configs`                         |
| Community Module        | `collectors`                                          | `collectors`                               |
| Extension Sync Worker   | `selector_configs`, `model_versions`                  | Via Ingestion pipeline                     |
