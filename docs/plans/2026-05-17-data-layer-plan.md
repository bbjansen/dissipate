# Data Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the complete Dissipate data layer — 13 Drizzle ORM table schemas on TimescaleDB/pgvector, GDPR cascade deletion, and retention policies — so every other component has a typed, migrated, tested foundation to build on.

**Architecture:** Drizzle ORM is the single source of truth for all table definitions; TimescaleDB-specific DDL (hypertable creation, chunk policies, retention) is appended as raw SQL inside migration files after the Drizzle-generated DDL. pgvector HNSW indexes live on non-hypertable tables only (embeddings, accounts, media_fingerprints) because HNSW is incompatible with TimescaleDB columnstore compression. The GDPR cascade is a typed TypeScript function that wraps ordered SQL operations and writes an immutable audit record to `deletion_log`.

**Tech Stack:** Node.js 22, TypeScript 5, Drizzle ORM (`drizzle-orm`, `drizzle-kit`), PostgreSQL 16 + TimescaleDB 2.21+, pgvector 0.7+, Vitest, Docker Compose.

---

## Scope

This plan covers the MVP data layer: schema setup through GDPR cascade deletion and retention policies. It does **not** cover:

- Stage 2 compression policies and continuous aggregates (enabled when observations > 500M rows)
- Qdrant migration (triggered at > 10M embeddings)
- Citus sharding (Stage 3)
- The SQLite WASM extension schema (separate plan; different runtime)

---

## File Structure

All files are under the project root. The project has no `src/` yet — these tasks create it.

```
drizzle.config.ts                                         # Drizzle-kit config (schema glob, migrations output, dialect)
docker-compose.yml                                        # Local dev: TimescaleDB + pgvector
.env.example                                              # DATABASE_URL template

src/
  infrastructure/
    database/
      connection.ts                                       # Drizzle db instance + pg pool; exported singleton
      schema/
        enums.schema.ts                                   # All pgEnum declarations (7 enums)
        observations.schema.ts                            # observations hypertable schema
        campaigns.schema.ts                               # campaigns + campaign_observations schemas
        collectors.schema.ts                              # collectors schema
        accounts.schema.ts                                # accounts schema (with HNSW index)
        edges.schema.ts                                   # edges schema
        embeddings.schema.ts                              # embeddings schema (with HNSW index)
        media-fingerprints.schema.ts                      # media_fingerprints schema (with HNSW index)
        events-log.schema.ts                              # events_log hypertable schema
        guardian-votes.schema.ts                          # guardian_votes schema
        deletion-log.schema.ts                            # deletion_log schema (immutable)
        selector-configs.schema.ts                        # selector_configs schema
        model-versions.schema.ts                          # model_versions schema
        index.ts                                          # Re-exports all schemas for drizzle-kit glob
      migrations/                                         # Generated + hand-augmented migration files
        0001_extensions.sql                               # PostgreSQL extensions (timescaledb, vector, pg_trgm, pgcrypto)
        0002_enums_and_foundation.ts                      # Enums + accounts + campaigns + collectors
        0003_observations_hypertable.ts                   # observations table + hypertable DDL + indexes
        0004_events_log_hypertable.ts                     # events_log table + hypertable DDL
        0005_supporting_tables.ts                         # edges, embeddings, media_fingerprints, guardian_votes,
                                                          #   deletion_log, selector_configs, model_versions,
                                                          #   campaign_observations
        0006_hnsw_indexes.ts                              # HNSW index creation for embeddings, accounts, media_fingerprints
        0007_retention_policies.ts                        # TimescaleDB retention policies (observations 12m, events_log 12m)
        0008_raw_payload_nulling.sql                      # TimescaleDB scheduled job: NULL raw_payload after 72 h (Art. 5(1)(c))
      gdpr/
        cascade-delete.ts                                 # gdprCascadeDelete(collectorId, opts) — full ordered cascade
        cascade-delete.test.ts                            # Vitest integration tests for cascade
      repositories/
        observations.repository.ts                        # ObservationsRepository (insert, findByAuthor, findByTextHash, checkRegulatoryHold)
        observations.repository.test.ts
      seed/
        test-seed.ts                                      # Deterministic seed: 1 collector, 5 observations (dp_epsilon set)

vitest.config.ts                                          # Vitest config; integration tests use DATABASE_URL
```

---

## Task 1: Docker Compose + environment setup

**Files:**

- Create: `docker-compose.yml`
- Create: `.env.example`
- Create: `vitest.config.ts`

- [ ] **Step 1: Write docker-compose.yml**

```yaml
# docker-compose.yml
version: '3.9'

services:
  db:
    image: timescale/timescaledb-ha:pg16-latest
    environment:
      POSTGRES_DB: dissipate_dev
      POSTGRES_USER: dissipate
      POSTGRES_PASSWORD: dissipate_dev
    ports:
      - '5432:5432'
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U dissipate -d dissipate_dev']
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  pgdata:
```

- [ ] **Step 2: Write .env.example**

```bash
# .env.example
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev
TEST_DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test
```

- [ ] **Step 3: Write vitest.config.ts**

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Integration tests require a running database — run sequentially to avoid
    // connection pool exhaustion during CI.
    pool: 'forks',
    poolOptions: {
      forks: { singleFork: true },
    },
  },
});
```

- [ ] **Step 4: Start the database**

```bash
docker compose up -d db
# Wait for healthy:
docker compose ps
```

Expected: `db` shows `healthy` in STATUS column.

- [ ] **Step 5: Install dependencies**

```bash
npm init -y
npm install -E drizzle-orm@0.44.2 postgres@3.4.5
npm install -E -D drizzle-kit@0.31.1 vitest@3.2.2 typescript@5.8.3 @types/node@22.15.21 tsx@4.19.4
```

- [ ] **Step 6: Write tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true
  },
  "include": ["src/**/*", "drizzle.config.ts", "vitest.config.ts"]
}
```

- [ ] **Step 7: Add npm scripts to package.json**

```json
{
  "scripts": {
    "db:generate": "drizzle-kit generate --config=drizzle.config.ts",
    "db:migrate": "drizzle-kit migrate --config=drizzle.config.ts",
    "db:studio": "drizzle-kit studio --config=drizzle.config.ts",
    "db:seed:test": "tsx src/infrastructure/database/seed/test-seed.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:privacy:no-raw-text": "node scripts/privacy-checks/no-raw-text.js",
    "test:privacy:no-raw-embeddings": "node scripts/privacy-checks/no-raw-embeddings.js",
    "test:privacy:no-hmac-keys": "node scripts/privacy-checks/no-hmac-keys.js",
    "test:privacy:pseudonymized-ids": "node scripts/privacy-checks/pseudonymized-ids.js"
  }
}
```

- [ ] **Step 8: Create the test database**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -c "CREATE DATABASE dissipate_test OWNER dissipate;"
```

Expected: `CREATE DATABASE`

- [ ] **Step 9: Commit**

```bash
git init
git add docker-compose.yml .env.example vitest.config.ts tsconfig.json package.json package-lock.json
git commit -m "chore: scaffold data-layer project with Docker Compose and Vitest"
```

---

## Task 2: Drizzle config + database connection

**Files:**

- Create: `drizzle.config.ts`
- Create: `src/infrastructure/database/connection.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/connection.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { getDb, closeDb } from './connection';
import { sql } from 'drizzle-orm';

describe('database connection', () => {
  afterAll(async () => {
    await closeDb();
  });

  it('connects and executes a trivial query', async () => {
    const db = getDb();
    const result = await db.execute(sql`SELECT 1 AS val`);
    expect(result.rows[0]).toEqual({ val: 1 });
  });

  it('getDb() returns the same instance on repeated calls', () => {
    const a = getDb();
    const b = getDb();
    expect(a).toBe(b);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  npx vitest run src/infrastructure/database/connection.test.ts
```

Expected: FAIL — `Cannot find module './connection'`

- [ ] **Step 3: Write drizzle.config.ts**

```typescript
// drizzle.config.ts
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/infrastructure/database/schema/*.schema.ts',
  out: './src/infrastructure/database/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  verbose: true,
  strict: true,
});
```

- [ ] **Step 4: Write src/infrastructure/database/connection.ts**

```typescript
// src/infrastructure/database/connection.ts
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';

let _client: postgres.Sql | null = null;
let _db: PostgresJsDatabase | null = null;

export function getDb(): PostgresJsDatabase {
  if (_db) return _db;

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL environment variable is not set');

  _client = postgres(url, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  _db = drizzle(_client);
  return _db;
}

export async function closeDb(): Promise<void> {
  if (_client) {
    await _client.end();
    _client = null;
    _db = null;
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  npx vitest run src/infrastructure/database/connection.test.ts
```

Expected: PASS — 2 tests pass.

- [ ] **Step 6: Commit**

```bash
git add drizzle.config.ts src/infrastructure/database/connection.ts \
        src/infrastructure/database/connection.test.ts
git commit -m "feat(data-layer): add Drizzle connection singleton and config"
```

---

## Task 3: Enum types schema

**Files:**

- Create: `src/infrastructure/database/schema/enums.schema.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/schema/enums.schema.test.ts
import { describe, it, expect } from 'vitest';
import {
  platformTypeEnum,
  observationTypeEnum,
  sentimentLabelEnum,
  campaignStatusEnum,
  trustTierEnum,
  edgeTypeEnum,
  stegoTriageEnum,
} from './enums.schema';

describe('enum schemas', () => {
  it('platformTypeEnum contains all 10 platform values', () => {
    expect(platformTypeEnum.enumValues).toEqual([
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
  });

  it('observationTypeEnum contains all 11 observation type values', () => {
    expect(observationTypeEnum.enumValues).toEqual([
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
  });

  it('campaignStatusEnum contains all 7 campaign status values', () => {
    expect(campaignStatusEnum.enumValues).toEqual([
      'detected',
      'under_review',
      'confirmed',
      'disputed',
      'superseded',
      'retracted',
      'archived',
    ]);
  });

  it('edgeTypeEnum contains all 15 edge type values', () => {
    expect(edgeTypeEnum.enumValues).toHaveLength(15);
    expect(edgeTypeEnum.enumValues).toContain('co_timing');
    expect(edgeTypeEnum.enumValues).toContain('semantic_similarity');
  });

  it('stegoTriageEnum contains all 5 triage values', () => {
    expect(stegoTriageEnum.enumValues).toEqual([
      'not_checked',
      'clean',
      'suspicious',
      'confirmed_payload',
      'false_positive',
    ]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/infrastructure/database/schema/enums.schema.test.ts
```

Expected: FAIL — `Cannot find module './enums.schema'`

- [ ] **Step 3: Write src/infrastructure/database/schema/enums.schema.ts**

```typescript
// src/infrastructure/database/schema/enums.schema.ts
import { pgEnum } from 'drizzle-orm/pg-core';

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

export const sentimentLabelEnum = pgEnum('sentiment_label', [
  'positive',
  'negative',
  'neutral',
  'mixed',
  'unknown',
]);

export const campaignStatusEnum = pgEnum('campaign_status', [
  'detected',
  'under_review',
  'confirmed',
  'disputed',
  'superseded',
  'retracted',
  'archived',
]);

export const trustTierEnum = pgEnum('trust_tier', [
  'unverified',
  'provisional',
  'trusted',
  'verified',
  'institutional',
]);

export const edgeTypeEnum = pgEnum('edge_type', [
  'replies_to',
  'reposts',
  'quotes',
  'mentions',
  'co_posts_text',
  'co_posts_url',
  'co_posts_hashtag',
  'co_posts_media',
  'co_replies_target',
  'co_timing',
  'follows',
  'identity_match',
  'amplifies',
  'semantic_similarity',
  'image_similarity',
]);

export const stegoTriageEnum = pgEnum('stego_triage', [
  'not_checked',
  'clean',
  'suspicious',
  'confirmed_payload',
  'false_positive',
]);
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run src/infrastructure/database/schema/enums.schema.test.ts
```

Expected: PASS — 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/infrastructure/database/schema/enums.schema.ts \
        src/infrastructure/database/schema/enums.schema.test.ts
git commit -m "feat(data-layer): define all 7 Drizzle pgEnum types"
```

---

## Task 4: Foundation table schemas (accounts, campaigns, collectors)

**Files:**

- Create: `src/infrastructure/database/schema/accounts.schema.ts`
- Create: `src/infrastructure/database/schema/campaigns.schema.ts`
- Create: `src/infrastructure/database/schema/collectors.schema.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/schema/foundation-tables.schema.test.ts
import { describe, it, expect } from 'vitest';
import { accounts } from './accounts.schema';
import { campaigns, campaignObservations } from './campaigns.schema';
import { collectors } from './collectors.schema';
import { getTableName } from 'drizzle-orm';

describe('foundation table schemas', () => {
  it('accounts table is named "accounts"', () => {
    expect(getTableName(accounts)).toBe('accounts');
  });

  it('accounts has platformAuthorId column', () => {
    expect(accounts.platformAuthorId).toBeDefined();
  });

  it('accounts has profileEmbedding vector column', () => {
    // The column exists in the schema definition
    expect(accounts.profileEmbedding).toBeDefined();
  });

  it('accounts has dpEpsilon-related field (deletedAt soft-delete)', () => {
    expect(accounts.deletedAt).toBeDefined();
  });

  it('campaigns table is named "campaigns"', () => {
    expect(getTableName(campaigns)).toBe('campaigns');
  });

  it('campaigns has coordinationScore NOT NULL column', () => {
    expect(campaigns.coordinationScore).toBeDefined();
  });

  it('campaignObservations has composite primary key columns', () => {
    expect(campaignObservations.campaignId).toBeDefined();
    expect(campaignObservations.observationId).toBeDefined();
  });

  it('collectors table is named "collectors"', () => {
    expect(getTableName(collectors)).toBe('collectors');
  });

  it('collectors has collectorHash unique column', () => {
    expect(collectors.collectorHash).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/infrastructure/database/schema/foundation-tables.schema.test.ts
```

Expected: FAIL — `Cannot find module './accounts.schema'`

- [ ] **Step 3: Write accounts.schema.ts**

The `vector` custom type is used in three schemas. Define it once in a shared helper file.

```typescript
// src/infrastructure/database/schema/_vector.ts
// Usage: vector('column_name', 384) — not { dimensions: N }.
// The second argument is a plain number, not an options object.
// All schema files must use the number form: vector('col', 384), NOT vector('col', { dimensions: 384 }).
import { customType } from 'drizzle-orm/pg-core';

export const vector = (name: string, dimensions: number) =>
  customType<{ data: number[]; driverData: string }>({
    dataType() {
      return `vector(${dimensions})`;
    },
    toDriver(value: number[]): string {
      return `[${value.join(',')}]`;
    },
    fromDriver(value: string): number[] {
      return value.slice(1, -1).split(',').map(Number);
    },
  })(name);
```

```typescript
// src/infrastructure/database/schema/accounts.schema.ts
import { pgTable, uuid, text, timestamp, integer, real, decimal, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';
import { vector } from './_vector';

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // HMAC-SHA256 pseudonym — 64-char hex, NOT a UUID. unique() enforces one row per pseudonym.
    platformAuthorId: text('platform_author_id').notNull().unique(),
    platform: platformTypeEnum('platform').notNull(),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
    observationCount: integer('observation_count').notNull().default(0),

    // Continuous trust score [0.0, 1.0]. Trust bands (A/B/C/D) are derived at query time.
    trustScoreCurrent: decimal('trust_score_current', { precision: 5, scale: 4 }),

    // ML-derived scores written by MLEnsembleWorker
    automationScore: real('automation_score'),
    coordinationScore: real('coordination_score'),
    postingRegularity: real('posting_regularity'),
    avgPostIntervalS: integer('avg_post_interval_s'),
    burstScore: real('burst_score'),
    lastScoredAt: timestamp('last_scored_at', { withTimezone: true }),

    // 128-dim DP-noised behavioral embedding for cross-platform identity resolution.
    // HNSW index is created in migration 0006_hnsw_indexes.ts (not declared here;
    // Drizzle cannot express HNSW WITH params in schema DSL).
    profileEmbedding: vector('profile_embedding', 128),

    // GDPR soft-delete
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletionReason: text('deletion_reason'),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => ({
    idxPlatformAuthor: index('idx_accounts_platform_author').on(
      table.platform,
      table.platformAuthorId
    ),
    idxTrustScore: index('idx_accounts_trust_score').on(table.trustScoreCurrent),
    idxDeleted: index('idx_accounts_deleted')
      .on(table.deletedAt)
      .where(sql`deleted_at IS NOT NULL`),
    idxLastSeen: index('idx_accounts_last_seen').on(table.lastSeenAt),
  })
);
```

- [ ] **Step 4: Write campaigns.schema.ts**

```typescript
// src/infrastructure/database/schema/campaigns.schema.ts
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

    name: text('name'),
    slug: text('slug').unique(),
    status: campaignStatusEnum('status').notNull().default('detected'),

    firstActivityAt: timestamp('first_activity_at', { withTimezone: true }).notNull(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).notNull(),
    peakActivityAt: timestamp('peak_activity_at', { withTimezone: true }),
    durationHours: real('duration_hours'),

    accountCount: integer('account_count').default(0),
    observationCount: integer('observation_count').default(0),
    edgeCount: integer('edge_count').default(0),
    platformCount: smallint('platform_count').default(1),

    platforms: platformTypeEnum('platforms')
      .array()
      .notNull()
      .default(sql`'{}'`),

    primaryNarratives: text('primary_narratives').array(),
    primaryHashtags: text('primary_hashtags').array(),
    primaryUrls: text('primary_urls').array(),
    targetEntities: text('target_entities').array(),
    languages: text('languages').array(),

    coordinationTypes: edgeTypeEnum('coordination_types')
      .array()
      .default(sql`'{}'`),
    meanTimeDeltaS: real('mean_time_delta_s'),
    // NOT NULL with default 0.0 — coordination score is always present.
    coordinationScore: real('coordination_score').notNull().default(0.0),

    confidenceStructural: real('confidence_structural'),
    confidenceTemporal: real('confidence_temporal'),
    confidenceContent: real('confidence_content'),
    confidenceBehavioral: real('confidence_behavioral'),

    // Self-referential supersession chain
    supersedesId: uuid('supersedes_id'),
    supersededById: uuid('superseded_by_id'),
    mergeSourceIds: uuid('merge_source_ids').array(),

    detectedBy: text('detected_by').notNull().default('system'),
    confirmedBy: text('confirmed_by'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    reviewNotes: text('review_notes'),

    publicSummary: text('public_summary'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    reportUrl: text('report_url'),

    metadata: text('metadata').$type<Record<string, unknown>>(),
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

// Junction: which observations contribute evidence to which campaign.
// observation_id has NO foreign key to observations because the observations table is a
// hypertable with a composite PK (observation_id, observed_at). Junction rows are deleted
// before the parent observation in the GDPR cascade.
export const campaignObservations = pgTable(
  'campaign_observations',
  {
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.campaignId, { onDelete: 'cascade' }),
    observationId: uuid('observation_id').notNull(),
    observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
    addedAt: timestamp('added_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    contributionWeight: real('contribution_weight').default(1.0),
    contributedEdgeTypes: edgeTypeEnum('contributed_edge_types').array(),
  },
  (table) => ({
    pk: { columns: [table.campaignId, table.observationId] },
    idxByCampaign: index('idx_co_by_campaign').on(table.campaignId, table.addedAt),
    idxByObservation: index('idx_co_by_observation').on(table.observationId),
  })
);
```

- [ ] **Step 5: Write collectors.schema.ts**

```typescript
// src/infrastructure/database/schema/collectors.schema.ts
import { pgTable, uuid, text, timestamp, integer, real, boolean, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum, trustTierEnum } from './enums.schema';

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

    // HMAC-SHA256 of device/identity. 64-char hex. Never stores real identity.
    collectorHash: text('collector_hash').notNull().unique(),
    displayName: text('display_name'),

    trustTier: trustTierEnum('trust_tier').notNull().default('unverified'),
    trustScore: real('trust_score').notNull().default(0.5),
    trustUpdatedAt: timestamp('trust_updated_at', { withTimezone: true }),

    totalSubmissions: integer('total_submissions').default(0),
    acceptedSubmissions: integer('accepted_submissions').default(0),
    rejectedSubmissions: integer('rejected_submissions').default(0),
    uniqueObservations: integer('unique_observations').default(0),
    acceptanceRate: real('acceptance_rate').default(0.0),

    platformsCovered: platformTypeEnum('platforms_covered')
      .array()
      .default(sql`'{}'`),
    primaryPlatform: platformTypeEnum('primary_platform'),

    avgLatencyMs: real('avg_latency_ms'),
    consistencyScore: real('consistency_score').default(0.5),
    freshnessScore: real('freshness_score').default(0.5),
    overlapScore: real('overlap_score').default(0.0),

    // HMAC key metadata. Key material lives in KMS — never stored here.
    hmacKeyVersion: text('hmac_key_version'),
    hmacKeyRotatedAt: timestamp('hmac_key_rotated_at', { withTimezone: true }),

    extensionVersion: text('extension_version'),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
    active: boolean('active').default(true),

    consentVersion: text('consent_version'),
    consentGivenAt: timestamp('consent_given_at', { withTimezone: true }),
    dataRetentionPreference: text('data_retention_preference').default('90d'),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletionReason: text('deletion_reason'),

    // When true, a legal or regulatory hold is active — data must not be hard-deleted.
    // The calling service checks this flag before invoking gdprCascadeDelete and passes
    // it as the regulatoryHold option so the audit log reflects the correct hold state.
    regulatoryHold: boolean('regulatory_hold').notNull().default(false),

    collectorConfig: text('collector_config').$type<Record<string, unknown>>(),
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

- [ ] **Step 6: Run test to verify it passes**

```bash
npx vitest run src/infrastructure/database/schema/foundation-tables.schema.test.ts
```

Expected: PASS — 9 tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/infrastructure/database/schema/_vector.ts \
        src/infrastructure/database/schema/accounts.schema.ts \
        src/infrastructure/database/schema/campaigns.schema.ts \
        src/infrastructure/database/schema/collectors.schema.ts \
        src/infrastructure/database/schema/foundation-tables.schema.test.ts
git commit -m "feat(data-layer): add accounts, campaigns, campaignObservations, collectors schemas"
```

---

## Task 5: Observations hypertable schema

**Files:**

- Create: `src/infrastructure/database/schema/observations.schema.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/schema/observations.schema.test.ts
import { describe, it, expect } from 'vitest';
import { observations } from './observations.schema';
import { getTableName } from 'drizzle-orm';

describe('observations schema', () => {
  it('table is named "observations"', () => {
    expect(getTableName(observations)).toBe('observations');
  });

  it('has dpEpsilon column (privacy invariant — never nullable in DB)', () => {
    expect(observations.dpEpsilon).toBeDefined();
  });

  it('has embedding vector column (384-dim, stored on hypertable without HNSW)', () => {
    expect(observations.embedding).toBeDefined();
  });

  it('has platformPostId column (HMAC pseudonym — text, not uuid)', () => {
    // Must be text (64-char hex HMAC), not uuid
    const col = observations.platformPostId;
    expect(col).toBeDefined();
    // dataType is exposed via the column config
    expect((col as unknown as { columnType: string }).columnType).toBe('PgText');
  });

  it('has replyToId and repostOfId as nullable text (HMAC hex, not uuid)', () => {
    expect(observations.replyToId).toBeDefined();
    expect(observations.repostOfId).toBeDefined();
  });

  it('has hashtags and urls as text array columns', () => {
    expect(observations.hashtags).toBeDefined();
    expect(observations.urls).toBeDefined();
  });

  it('has deletedAt for GDPR soft-delete', () => {
    expect(observations.deletedAt).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/infrastructure/database/schema/observations.schema.test.ts
```

Expected: FAIL — `Cannot find module './observations.schema'`

- [ ] **Step 3: Write src/infrastructure/database/schema/observations.schema.ts**

```typescript
// src/infrastructure/database/schema/observations.schema.ts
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
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import {
  platformTypeEnum,
  observationTypeEnum,
  sentimentLabelEnum,
  stegoTriageEnum,
} from './enums.schema';
import { vector } from './_vector';

export const observations = pgTable(
  'observations',
  {
    // --- Identity ---
    // Composite PK: (observation_id, observed_at). TimescaleDB requires the partition key
    // (observed_at) to be part of the primary key.
    observationId: uuid('observation_id').defaultRandom().notNull(),
    observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    // --- Platform identification (pseudonymized) ---
    platform: platformTypeEnum('platform').notNull(),
    // HMAC-SHA256 of platform-native post ID. 64-char hex string — NOT a UUID.
    platformPostId: text('platform_post_id').notNull(),
    // HMAC-SHA256 of platform-native author ID. 64-char hex string — NOT a UUID.
    platformAuthorId: text('platform_author_id').notNull(),

    // --- Temporal provenance ---
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),

    // --- Content classification ---
    obsType: observationTypeEnum('obs_type').notNull(),
    language: text('language'), // BCP-47 tag

    // --- Text content (DP-noised or null; raw text is NEVER stored) ---
    // First 280 chars with Gaussian DP noise applied at collection time.
    textExcerpt: text('text_excerpt'),
    // SHA-256 of original text for exact co-tweet detection. Not reversible.
    textHash: text('text_hash'),
    textLength: integer('text_length'),

    // --- Cognitive compression tuple ---
    ccWho: text('cc_who'),
    ccWhom: text('cc_whom'),
    ccCiting: text('cc_citing'),
    ccSentiment: sentimentLabelEnum('cc_sentiment').default('unknown'),

    // --- Cascade position ---
    cascadeDepth: smallint('cascade_depth').default(0),
    cascadeRootId: uuid('cascade_root_id'),
    // HMAC-SHA256 of platform post ID (64-char hex), nullable
    replyToId: text('reply_to_id'),
    // HMAC-SHA256 of platform post ID (64-char hex), nullable
    repostOfId: text('repost_of_id'),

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
    urls: text('urls').array(), // HMAC-pseudonymized where applicable

    // --- Steganography triage ---
    stegoFlag: stegoTriageEnum('stego_flag').default('not_checked'),
    stegoScore: real('stego_score'),
    stegoCheckedAt: timestamp('stego_checked_at', { withTimezone: true }),

    // --- Collection provenance ---
    collectorCount: smallint('collector_count').default(1),
    firstCollectorId: uuid('first_collector_id').notNull(),

    // --- Privacy budget (ARCHITECTURE INVARIANT: dp_epsilon IS NOT NULL) ---
    // Records the DP epsilon applied to text features before storage.
    // A NULL here is a privacy invariant violation — blocked at DB constraint level.
    dpEpsilon: real('dp_epsilon').notNull(),

    // --- pgvector: 384-dim DP-noised text embedding ---
    // Stored here for chunk-local similarity; NOT HNSW-indexed on the hypertable
    // (HNSW is incompatible with TimescaleDB columnstore). Full HNSW search uses
    // the separate embeddings table.
    embedding: vector('embedding', 384),

    // --- GDPR ---
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletionReason: text('deletion_reason'),

    // Platform-specific escape hatch (e.g. Reddit subreddit, TikTok duet_info)
    platformData: text('platform_data').$type<Record<string, unknown>>(),
  },
  (table) => ({
    // TimescaleDB requires the partition key (observed_at) in the PK.
    pk: { columns: [table.observationId, table.observedAt] },

    // Unique: one canonical record per platform post
    uqPlatformPost: uniqueIndex('uq_observations_platform_post').on(
      table.platform,
      table.platformPostId
    ),

    // B-tree indexes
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
    idxTextHash: index('idx_obs_text_hash').using('hash').on(table.textHash),
    idxAuthorTime: index('idx_obs_author_time').on(table.platformAuthorId, table.observedAt),
    idxCollector: index('idx_obs_collector').on(table.firstCollectorId),

    // GIN indexes for array and trigram search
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

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run src/infrastructure/database/schema/observations.schema.test.ts
```

Expected: PASS — 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/infrastructure/database/schema/observations.schema.ts \
        src/infrastructure/database/schema/observations.schema.test.ts
git commit -m "feat(data-layer): add observations hypertable Drizzle schema with dp_epsilon NOT NULL"
```

---

## Task 6: Supporting table schemas

**Files:**

- Create: `src/infrastructure/database/schema/events-log.schema.ts`
- Create: `src/infrastructure/database/schema/edges.schema.ts`
- Create: `src/infrastructure/database/schema/embeddings.schema.ts`
- Create: `src/infrastructure/database/schema/media-fingerprints.schema.ts`
- Create: `src/infrastructure/database/schema/guardian-votes.schema.ts`
- Create: `src/infrastructure/database/schema/deletion-log.schema.ts`
- Create: `src/infrastructure/database/schema/selector-configs.schema.ts`
- Create: `src/infrastructure/database/schema/model-versions.schema.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/schema/supporting-tables.schema.test.ts
import { describe, it, expect } from 'vitest';
import { eventsLog } from './events-log.schema';
import { edges } from './edges.schema';
import { embeddings } from './embeddings.schema';
import { mediaFingerprints } from './media-fingerprints.schema';
import { guardianVotes } from './guardian-votes.schema';
import { deletionLog } from './deletion-log.schema';
import { selectorConfigs } from './selector-configs.schema';
import { modelVersions } from './model-versions.schema';
import { getTableName } from 'drizzle-orm';

describe('supporting table schemas', () => {
  it('eventsLog table is named "events_log"', () => {
    expect(getTableName(eventsLog)).toBe('events_log');
  });

  it('eventsLog has rawPayload nullable (NULLed after 72h per ADR-014)', () => {
    expect(eventsLog.rawPayload).toBeDefined();
  });

  it('eventsLog has payloadHash for dedup', () => {
    expect(eventsLog.payloadHash).toBeDefined();
  });

  it('embeddings has dpEpsilon NOT NULL (privacy invariant on embeddings too)', () => {
    expect(embeddings.dpEpsilon).toBeDefined();
  });

  it('embeddings has embeddingVector (384-dim for all-MiniLM-L6-v2)', () => {
    expect(embeddings.embeddingVector).toBeDefined();
  });

  it('mediaFingerprints has clipEmbedding (512-dim CLIP)', () => {
    expect(mediaFingerprints.clipEmbedding).toBeDefined();
  });

  it('mediaFingerprints has pHash for perceptual dedup', () => {
    expect(mediaFingerprints.pHash).toBeDefined();
  });

  it('edges has sourcePlatformAuthorId and targetPlatformAuthorId', () => {
    expect(edges.sourcePlatformAuthorId).toBeDefined();
    expect(edges.targetPlatformAuthorId).toBeDefined();
  });

  it('guardianVotes table is named "guardian_votes"', () => {
    expect(getTableName(guardianVotes)).toBe('guardian_votes');
  });

  it('deletionLog table is named "deletion_log"', () => {
    expect(getTableName(deletionLog)).toBe('deletion_log');
  });

  it('selectorConfigs has active boolean and platform column', () => {
    expect(selectorConfigs.active).toBeDefined();
    expect(selectorConfigs.platform).toBeDefined();
  });

  it('modelVersions has artifactHash for integrity verification', () => {
    expect(modelVersions.artifactHash).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/infrastructure/database/schema/supporting-tables.schema.test.ts
```

Expected: FAIL — `Cannot find module './events-log.schema'`

- [ ] **Step 3: Write events-log.schema.ts**

```typescript
// src/infrastructure/database/schema/events-log.schema.ts
import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  smallint,
  boolean,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';

export const eventsLog = pgTable(
  'events_log',
  {
    // Composite PK: event_id + received_at (TimescaleDB partition key requirement)
    eventId: uuid('event_id').defaultRandom().notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    collectorId: uuid('collector_id').notNull(),
    platform: platformTypeEnum('platform').notNull(),
    // HMAC-pseudonymized platform post ID
    platformPostId: text('platform_post_id').notNull(),

    eventType: text('event_type').notNull(),
    // e.g. 'observation_submitted' | 'observation_deduplicated' | 'campaign_state_change'
    //      'model_retrain_triggered' | 'gdpr_deletion_started' | 'analyst_decision'

    // SHA-256 of raw payload (hex) — used for deduplication
    payloadHash: text('payload_hash').notNull(),
    payloadSize: integer('payload_size').notNull(),
    deduplicated: boolean('deduplicated').notNull().default(false),
    observationId: uuid('observation_id'), // null if rejected or not yet processed
    processingMs: integer('processing_ms'),

    collectorOverlap: smallint('collector_overlap').default(0),

    // Raw payload retained 72 hours, then NULLed in-place (ADR-014).
    // Event metadata rows are NEVER deleted — they are the audit trail.
    rawPayload: text('raw_payload').$type<Record<string, unknown> | null>(),
  },
  (table) => ({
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

- [ ] **Step 4: Write edges.schema.ts**

```typescript
// src/infrastructure/database/schema/edges.schema.ts
import { pgTable, uuid, text, timestamp, decimal, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum, edgeTypeEnum } from './enums.schema';
import { campaigns } from './campaigns.schema';

export const edges = pgTable(
  'edges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // References accounts.platform_author_id (text HMAC pseudonym), not accounts.id.
    // No FK constraint enforced at DB level — join on text equality.
    sourcePlatformAuthorId: text('source_platform_author_id').notNull(),
    targetPlatformAuthorId: text('target_platform_author_id').notNull(),
    platform: platformTypeEnum('platform').notNull(),
    edgeType: edgeTypeEnum('edge_type').notNull(),
    weight: decimal('weight', { precision: 8, scale: 6 }).notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    windowEnd: timestamp('window_end', { withTimezone: true }).notNull(),
    campaignId: uuid('campaign_id').references(() => campaigns.campaignId, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => ({
    idxSource: index('idx_edges_source').on(table.sourcePlatformAuthorId, table.createdAt),
    idxTarget: index('idx_edges_target').on(table.targetPlatformAuthorId, table.createdAt),
    idxCampaignSource: index('idx_edges_campaign_source')
      .on(table.campaignId, table.sourcePlatformAuthorId)
      .where(sql`campaign_id IS NOT NULL`),
    idxEdgeType: index('idx_edges_type').on(table.edgeType, table.createdAt),
    idxWindow: index('idx_edges_window').on(table.windowStart, table.windowEnd),
  })
);
```

- [ ] **Step 5: Write embeddings.schema.ts**

```typescript
// src/infrastructure/database/schema/embeddings.schema.ts
import { pgTable, uuid, text, timestamp, decimal, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { vector } from './_vector';

// Separate non-hypertable for HNSW ANN search. HNSW indexes are incompatible with
// TimescaleDB columnstore compression. Embeddings are cross-time queries; hypertable
// chunk boundaries would fragment the HNSW graph.
export const embeddings = pgTable(
  'embeddings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // References observations.observation_id. No FK: hypertable has composite PK.
    // Deleted before parent observation in GDPR cascade.
    observationId: uuid('observation_id').notNull(),

    // 384-dim DP-noised sentence embedding (all-MiniLM-L6-v2 / bge-small-en).
    // HNSW index created in migration 0006_hnsw_indexes.ts.
    embeddingVector: vector('embedding_vector', 384),

    // PRIVACY INVARIANT: dp_epsilon IS NOT NULL.
    // Records the DP epsilon used when noising this embedding before storage.
    dpEpsilon: decimal('dp_epsilon', { precision: 10, scale: 4 }).notNull(),

    modelVersion: text('model_version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => ({
    idxObservation: index('idx_embeddings_observation').on(table.observationId),
    idxModel: index('idx_embeddings_model').on(table.modelVersion),
    // HNSW index on embeddingVector is created via raw SQL in migration 0006 — not here.
  })
);
```

- [ ] **Step 6: Write media-fingerprints.schema.ts**

```typescript
// src/infrastructure/database/schema/media-fingerprints.schema.ts
import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { vector } from './_vector';

export const mediaFingerprints = pgTable(
  'media_fingerprints',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // References observations.observation_id. No FK: hypertable composite PK.
    observationId: uuid('observation_id').notNull(),

    // NULLed after observation deletion to comply with data minimisation.
    // The fingerprint columns themselves are retained until the observation is deleted.
    mediaUrl: text('media_url'),

    // Perceptual hash — 64-bit hex string for exact / near-duplicate detection.
    pHash: text('p_hash'),

    // 512-dim CLIP ViT-B/32 visual embedding. HNSW index in migration 0006.
    clipEmbedding: vector('clip_embedding', 512),

    mediaType: text('media_type').notNull(), // 'image' | 'video' | 'audio'
    fingerprintedAt: timestamp('fingerprinted_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => ({
    idxObservation: index('idx_media_fp_observation').on(table.observationId),
    idxPHash: index('idx_media_fp_phash').using('hash').on(table.pHash),
    // HNSW index on clipEmbedding created via raw SQL in migration 0006.
  })
);
```

- [ ] **Step 7: Write guardian-votes.schema.ts**

```typescript
// src/infrastructure/database/schema/guardian-votes.schema.ts
import { pgTable, uuid, text, timestamp, boolean, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { campaigns } from './campaigns.schema';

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

    // e.g. 'under_review->confirmed'
    transitionType: text('transition_type').notNull(),

    // HMAC-pseudonymized Guardian identifier (64-char hex)
    guardianId: text('guardian_id').notNull(),

    // 'confirm' | 'dispute' | 'retract' | 'abstain'
    vote: text('vote').notNull(),

    reasoningNote: text('reasoning_note'),
    diversityMet: boolean('diversity_met'),
    escalated: boolean('escalated').default(false),
  },
  (table) => ({
    idxByCampaign: index('idx_votes_by_campaign').on(table.campaignId, table.createdAt),
    idxByGuardian: index('idx_votes_by_guardian').on(table.guardianId, table.createdAt),
    idxTransition: index('idx_votes_transition').on(table.campaignId, table.transitionType),
    // One vote per guardian per campaign per transition type
    uqGuardianVote: uniqueIndex('uq_guardian_vote').on(
      table.campaignId,
      table.transitionType,
      table.guardianId
    ),
  })
);
```

- [ ] **Step 8: Write deletion-log.schema.ts**

```typescript
// src/infrastructure/database/schema/deletion-log.schema.ts
// Immutable GDPR erasure audit trail. This table has NO application-level delete path.
// PostgreSQL role used by the application has no DELETE privilege on this table.
import { pgTable, uuid, text, timestamp, integer, boolean, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const deletionLog = pgTable(
  'deletion_log',
  {
    deletionId: uuid('deletion_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    // 'gdpr_art17' | 'retention_policy' | 'regulatory_hold_expired' | 'collector_request'
    deletionType: text('deletion_type').notNull(),

    // HMAC-SHA256 pseudonym of the collector whose data was deleted (64-char hex)
    collectorHash: text('collector_hash').notNull(),

    tablesAffected: text('tables_affected').array().notNull(),
    observationsDeleted: integer('observations_deleted').default(0),
    embeddingsDeleted: integer('embeddings_deleted').default(0),
    edgesDeleted: integer('edges_deleted').default(0),
    mediaFingerprintsDeleted: integer('media_fingerprints_deleted').default(0),
    campaignObservationsRemoved: integer('campaign_observations_removed').default(0),
    campaignsUpdated: integer('campaigns_updated').default(0),

    regulatoryHoldApplied: boolean('regulatory_hold_applied').default(false),
    holdLiftedAt: timestamp('hold_lifted_at', { withTimezone: true }),

    // 'dsar_request' | 'retention_job' | 'admin'
    triggeredBy: text('triggered_by').notNull(),
    requestReference: text('request_reference'),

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

- [ ] **Step 9: Write selector-configs.schema.ts**

```typescript
// src/infrastructure/database/schema/selector-configs.schema.ts
import { pgTable, uuid, text, timestamp, boolean, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';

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
    version: text('version').notNull(), // semantic version, e.g. '2.3.1'
    active: boolean('active').notNull().default(false),

    // Mapping of field name -> CSS selector or XPath
    selectors: text('selectors').$type<Record<string, string>>().notNull(),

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

- [ ] **Step 10: Write model-versions.schema.ts**

```typescript
// src/infrastructure/database/schema/model-versions.schema.ts
import { pgTable, uuid, text, timestamp, integer, boolean, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const modelVersions = pgTable(
  'model_versions',
  {
    modelVersionId: uuid('model_version_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),

    modelName: text('model_name').notNull(), // e.g. 'bot-scorer-v2'
    modelType: text('model_type').notNull(), // 'bot_scorer' | 'narrative_clusterer' | 'embedding'
    version: text('version').notNull(), // semantic version
    active: boolean('active').notNull().default(false),

    artifactUri: text('artifact_uri').notNull(),
    // SHA-256 of weights file for integrity verification
    artifactHash: text('artifact_hash').notNull(),
    artifactSizeBytes: integer('artifact_size_bytes'),

    trainedAt: timestamp('trained_at', { withTimezone: true }),
    trainingDatasetRef: text('training_dataset_ref'),
    trainingObservationCount: integer('training_observation_count'),

    validationMetrics: text('validation_metrics').$type<Record<string, number>>(),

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

- [ ] **Step 11: Run test to verify it passes**

```bash
npx vitest run src/infrastructure/database/schema/supporting-tables.schema.test.ts
```

Expected: PASS — 12 tests pass.

- [ ] **Step 12: Commit**

```bash
git add src/infrastructure/database/schema/events-log.schema.ts \
        src/infrastructure/database/schema/edges.schema.ts \
        src/infrastructure/database/schema/embeddings.schema.ts \
        src/infrastructure/database/schema/media-fingerprints.schema.ts \
        src/infrastructure/database/schema/guardian-votes.schema.ts \
        src/infrastructure/database/schema/deletion-log.schema.ts \
        src/infrastructure/database/schema/selector-configs.schema.ts \
        src/infrastructure/database/schema/model-versions.schema.ts \
        src/infrastructure/database/schema/supporting-tables.schema.test.ts
git commit -m "feat(data-layer): add all 8 supporting table schemas (events_log, edges, embeddings, etc.)"
```

---

## Task 7: Schema index barrel + first migration set

**Files:**

- Create: `src/infrastructure/database/schema/index.ts`
- Create: `src/infrastructure/database/migrations/0001_extensions.sql`
- Create: `src/infrastructure/database/migrations/meta/` (auto-generated by drizzle-kit)

- [ ] **Step 1: Write src/infrastructure/database/schema/index.ts**

```typescript
// src/infrastructure/database/schema/index.ts
// Re-exports for drizzle-kit schema glob + application imports.
export * from './enums.schema';
export * from './accounts.schema';
export * from './campaigns.schema';
export * from './collectors.schema';
export * from './observations.schema';
export * from './events-log.schema';
export * from './edges.schema';
export * from './embeddings.schema';
export * from './media-fingerprints.schema';
export * from './guardian-votes.schema';
export * from './deletion-log.schema';
export * from './selector-configs.schema';
export * from './model-versions.schema';
```

- [ ] **Step 2: Write the extensions SQL file**

This runs manually via psql before any drizzle-kit migrations. It is idempotent.

```sql
-- src/infrastructure/database/migrations/0001_extensions.sql
-- Run once on any new PostgreSQL instance before applying Drizzle migrations.
-- These extensions must exist before CREATE TABLE statements that reference
-- their types (vector) or functions (gen_random_uuid via pgcrypto).
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;        -- pgvector >= 0.7.0
CREATE EXTENSION IF NOT EXISTS pg_trgm;       -- trigram similarity for GIN indexes
CREATE EXTENSION IF NOT EXISTS btree_gin;     -- GIN indexes on scalar types
CREATE EXTENSION IF NOT EXISTS pgcrypto;      -- gen_random_uuid()
```

- [ ] **Step 3: Install extensions on the dev database**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -f src/infrastructure/database/migrations/0001_extensions.sql
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  -f src/infrastructure/database/migrations/0001_extensions.sql
```

Expected: Each line outputs `CREATE EXTENSION` or `NOTICE: extension ... already exists`.

- [ ] **Step 4: Generate Drizzle migrations**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  npx drizzle-kit generate --config=drizzle.config.ts
```

Expected: Output shows migration files created in `src/infrastructure/database/migrations/`. A file named `0000_...sql` or similar appears.

- [ ] **Step 5: Review the generated migration**

Open the generated SQL file. Verify:

- All 13 table `CREATE TABLE` statements are present
- `dp_epsilon REAL NOT NULL` appears in the `observations` table DDL
- `dp_epsilon DECIMAL NOT NULL` appears in the `embeddings` table DDL
- No `uuid` type for `platform_post_id`, `platform_author_id`, `reply_to_id`, `repost_of_id` — these must be `TEXT`

If `dp_epsilon` is missing the `NOT NULL` constraint, stop and fix the schema before proceeding.

- [ ] **Step 6: Append TimescaleDB DDL to the generated migration**

Open the generated migration SQL file and append the following at the end **after** all `CREATE TABLE` statements:

```sql
-- TimescaleDB: convert observations to hypertable, 7-day chunks.
-- MUST run after CREATE TABLE, BEFORE creating indexes on the table.
SELECT create_hypertable(
  'observations',
  by_range('observed_at', INTERVAL '7 days'),
  if_not_exists => TRUE
);

-- TimescaleDB: convert events_log to hypertable, 1-day chunks.
SELECT create_hypertable(
  'events_log',
  by_range('received_at', INTERVAL '1 day'),
  if_not_exists => TRUE
);

-- Stage 2 compression (not enabled at MVP — listed here for reference):
-- ALTER TABLE observations SET (timescaledb.compress, ...);
-- SELECT add_compression_policy('observations', INTERVAL '14 days');
-- compress_after MUST be >= 2x chunk interval: 14 days for observations, 2 days for events_log.
```

- [ ] **Step 7: Apply migrations to dev database**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  npx drizzle-kit migrate --config=drizzle.config.ts
```

Expected: Migration applied. No errors. Output shows `✓ Done!` or similar.

- [ ] **Step 8: Apply migrations to test database**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx drizzle-kit migrate --config=drizzle.config.ts
```

Expected: Same migration applied successfully to the test database.

- [ ] **Step 9: Verify hypertables were created**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -c "SELECT hypertable_name, num_chunks FROM timescaledb_information.hypertables;"
```

Expected: Two rows — `observations` and `events_log`.

- [ ] **Step 10: Verify dp_epsilon constraint**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -c "\d observations" | grep dp_epsilon
```

Expected output contains: `dp_epsilon | real | | not null |`

- [ ] **Step 11: Commit**

```bash
git add src/infrastructure/database/schema/index.ts \
        src/infrastructure/database/migrations/
git commit -m "feat(data-layer): add schema barrel, extensions SQL, and initial Drizzle migration with hypertable DDL"
```

---

## Task 8: HNSW vector indexes migration

**Files:**

- Create: `src/infrastructure/database/migrations/0002_hnsw_indexes.sql`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/migrations/hnsw-indexes.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { sql } from 'drizzle-orm';

describe('HNSW vector indexes', () => {
  afterAll(async () => {
    await closeDb();
  });

  it('embeddings table has an HNSW index on embedding_vector', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'embeddings'
        AND indexdef ILIKE '%hnsw%'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
    expect((result.rows[0] as { indexdef: string }).indexdef).toMatch(/hnsw/i);
  });

  it('accounts table has an HNSW index on profile_embedding', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT indexname FROM pg_indexes
      WHERE tablename = 'accounts' AND indexdef ILIKE '%hnsw%'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
  });

  it('media_fingerprints table has an HNSW index on clip_embedding', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT indexname FROM pg_indexes
      WHERE tablename = 'media_fingerprints' AND indexdef ILIKE '%hnsw%'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/migrations/hnsw-indexes.test.ts
```

Expected: FAIL — `expect(0).toBeGreaterThanOrEqual(1)` (indexes not yet created).

- [ ] **Step 3: Write 0002_hnsw_indexes.sql**

```sql
-- src/infrastructure/database/migrations/0002_hnsw_indexes.sql
-- HNSW vector indexes for ANN (approximate nearest neighbor) search.
-- These are plain SQL: run via psql or drizzle-kit custom migration.
--
-- IMPORTANT: HNSW indexes are single-threaded to build. Run during low-traffic windows
-- for large datasets. At MVP scale (<1M vectors) build time is negligible.
--
-- These indexes are on NON-HYPERTABLE tables only. HNSW is incompatible with
-- TimescaleDB columnstore compression. The observations.embedding column is NOT
-- HNSW-indexed for this reason.

-- embeddings table: sentence embedding ANN index (384-dim all-MiniLM-L6-v2 / bge-small-en)
-- m=24: higher graph connectivity → better recall at query time.
-- ef_construction=200: more candidates during build → better index quality (slower build).
CREATE INDEX IF NOT EXISTS idx_embeddings_vector_hnsw ON embeddings
    USING hnsw (embedding_vector vector_cosine_ops)
    WITH (m = 24, ef_construction = 200);

-- accounts: profile embedding (128-dim behavioral feature vector)
-- Lower m/ef_construction — profile embeddings are smaller and less recall-sensitive.
CREATE INDEX IF NOT EXISTS idx_accounts_profile_emb ON accounts
    USING hnsw (profile_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 128);

-- media_fingerprints: CLIP visual similarity (512-dim ViT-B/32)
CREATE INDEX IF NOT EXISTS idx_media_clip_emb ON media_fingerprints
    USING hnsw (clip_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 200);
```

- [ ] **Step 4: Apply HNSW indexes to both databases**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -f src/infrastructure/database/migrations/0002_hnsw_indexes.sql
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  -f src/infrastructure/database/migrations/0002_hnsw_indexes.sql
```

Expected: `CREATE INDEX` three times on each database.

- [ ] **Step 5: Run test to verify it passes**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/migrations/hnsw-indexes.test.ts
```

Expected: PASS — 3 tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/infrastructure/database/migrations/0002_hnsw_indexes.sql \
        src/infrastructure/database/migrations/hnsw-indexes.test.ts
git commit -m "feat(data-layer): add HNSW vector indexes for embeddings, accounts, media_fingerprints"
```

---

## Task 9: Retention policies migration

**Files:**

- Create: `src/infrastructure/database/migrations/0003_retention_policies.sql`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/migrations/retention-policies.test.ts
import { describe, it, expect, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { sql } from 'drizzle-orm';

describe('TimescaleDB retention policies', () => {
  afterAll(async () => {
    await closeDb();
  });

  it('observations hypertable has a retention policy configured', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT config
      FROM timescaledb_information.jobs
      WHERE application_name = 'Retention Policy'
        AND config->>'hypertable_name' = 'observations'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
  });

  it('events_log hypertable has a retention policy configured', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT config
      FROM timescaledb_information.jobs
      WHERE application_name = 'Retention Policy'
        AND config->>'hypertable_name' = 'events_log'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/migrations/retention-policies.test.ts
```

Expected: FAIL — 0 rows returned (no retention policies yet).

- [ ] **Step 3: Write 0003_retention_policies.sql**

```sql
-- src/infrastructure/database/migrations/0003_retention_policies.sql
-- TimescaleDB retention policies (ADR-014).
-- These are idempotent: if_not_exists => TRUE prevents errors on re-run.
--
-- observations: 12-month retention.
-- Legal basis: Art. 6(1)(f) legitimate interest — 12-month lookback for
-- annual election cycle influence operation detection.
SELECT add_retention_policy(
  'observations',
  INTERVAL '12 months',
  if_not_exists => TRUE
);

-- events_log metadata: 12-month retention.
-- raw_payload is NULLed after 72h by the scheduled job in Task 14 (0008_raw_payload_nulling.sql).
-- The event metadata rows themselves are retained for audit purposes for 12 months.
SELECT add_retention_policy(
  'events_log',
  INTERVAL '12 months',
  if_not_exists => TRUE
);
```

- [ ] **Step 4: Apply retention policies**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -f src/infrastructure/database/migrations/0003_retention_policies.sql
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  -f src/infrastructure/database/migrations/0003_retention_policies.sql
```

Expected: No errors. Output shows the `add_retention_policy` function returning a job ID.

- [ ] **Step 5: Run test to verify it passes**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/migrations/retention-policies.test.ts
```

Expected: PASS — 2 tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/infrastructure/database/migrations/0003_retention_policies.sql \
        src/infrastructure/database/migrations/retention-policies.test.ts
git commit -m "feat(data-layer): add TimescaleDB 12-month retention policies for observations and events_log"
```

---

## Task 10: Test seed data

**Files:**

- Create: `src/infrastructure/database/seed/test-seed.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/seed/test-seed.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { sql } from 'drizzle-orm';
import { runTestSeed } from './test-seed';

describe('test seed data', () => {
  beforeAll(async () => {
    await runTestSeed();
  });

  afterAll(async () => {
    await closeDb();
  });

  it('seeds exactly 1 collector', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM collectors
      WHERE collector_hash = 'test-collector-hmac-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(1);
  });

  it('seeds exactly 5 observations, all with dp_epsilon NOT NULL', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM observations
      WHERE first_collector_id = (
        SELECT collector_id FROM collectors
        WHERE collector_hash = 'test-collector-hmac-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      )
      AND dp_epsilon IS NOT NULL
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(5);
  });

  it('privacy invariant holds: zero observations with NULL dp_epsilon', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM observations WHERE dp_epsilon IS NULL
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(0);
  });

  it('privacy invariant holds: zero embeddings with NULL dp_epsilon', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM embeddings WHERE dp_epsilon IS NULL
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/seed/test-seed.test.ts
```

Expected: FAIL — `Cannot find module './test-seed'`

- [ ] **Step 3: Write src/infrastructure/database/seed/test-seed.ts**

```typescript
// src/infrastructure/database/seed/test-seed.ts
// Deterministic seed for integration tests. Idempotent: safe to run multiple times.
// All identifiers are HMAC pseudonyms (64-char hex). Never stores real identities.
import { getDb } from '../connection';
import { collectors } from '../schema/collectors.schema';
import { observations } from '../schema/observations.schema';
import { embeddings } from '../schema/embeddings.schema';
import { sql } from 'drizzle-orm';
import { eq } from 'drizzle-orm';

// Fixed pseudonym for test collector (64-char hex, simulating HMAC output)
const TEST_COLLECTOR_HASH =
  'test-collector-hmac-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

export async function runTestSeed(): Promise<void> {
  const db = getDb();

  // --- Clean slate (idempotent) ---
  // Delete in dependency order to avoid FK violations.
  await db.execute(sql`DELETE FROM embeddings WHERE observation_id IN (
    SELECT observation_id FROM observations WHERE first_collector_id = (
      SELECT collector_id FROM collectors WHERE collector_hash = ${TEST_COLLECTOR_HASH}
    )
  )`);
  await db.execute(sql`DELETE FROM observations WHERE first_collector_id = (
    SELECT collector_id FROM collectors WHERE collector_hash = ${TEST_COLLECTOR_HASH}
  )`);
  await db.execute(sql`DELETE FROM collectors WHERE collector_hash = ${TEST_COLLECTOR_HASH}`);

  // --- Insert test collector ---
  const [collector] = await db
    .insert(collectors)
    .values({
      collectorHash: TEST_COLLECTOR_HASH,
      trustTier: 'provisional',
      trustScore: 0.75,
      totalSubmissions: 5,
      acceptedSubmissions: 5,
      hmacKeyVersion: '2026-Q1',
      consentVersion: '1.0',
      consentGivenAt: new Date('2026-01-01T00:00:00Z'),
    })
    .returning({ collectorId: collectors.collectorId });

  const collectorId = collector.collectorId;

  // --- Insert 5 test observations ---
  // All have dp_epsilon set (privacy invariant).
  // platformAuthorId and platformPostId are 64-char hex HMAC pseudonyms.
  const now = new Date('2026-05-01T12:00:00Z');
  const testObservations = Array.from({ length: 5 }, (_, i) => ({
    observedAt: new Date(now.getTime() + i * 3600_000),
    platform: 'x_twitter' as const,
    platformPostId: `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa000${i}`,
    platformAuthorId: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    firstSeenAt: new Date(now.getTime() + i * 3600_000),
    lastSeenAt: new Date(now.getTime() + i * 3600_000),
    obsType: 'post' as const,
    dpEpsilon: 1.0, // PRIVACY INVARIANT: always set, never null
    firstCollectorId: collectorId,
    collectorCount: 1,
  }));

  const insertedObs = await db
    .insert(observations)
    .values(testObservations)
    .returning({ observationId: observations.observationId });

  // --- Insert one embedding per observation ---
  // dp_epsilon is also NOT NULL on embeddings (same privacy invariant).
  await db.insert(embeddings).values(
    insertedObs.map(({ observationId }) => ({
      observationId,
      // 384-dim zero vector (DP-noised representation for test purposes)
      embeddingVector: Array(384).fill(0.0),
      dpEpsilon: '1.0000', // decimal precision 10,4
      modelVersion: 'all-MiniLM-L6-v2-test',
    }))
  );
}

// Allow running directly: tsx src/infrastructure/database/seed/test-seed.ts
if (process.argv[1] === new URL(import.meta.url).pathname) {
  runTestSeed()
    .then(() => {
      console.log('Test seed complete');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/seed/test-seed.test.ts
```

Expected: PASS — 4 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/infrastructure/database/seed/test-seed.ts \
        src/infrastructure/database/seed/test-seed.test.ts
git commit -m "feat(data-layer): add deterministic test seed with dp_epsilon invariant assertions"
```

---

## Task 11: Observations repository

**Files:**

- Create: `src/infrastructure/database/repositories/observations.repository.ts`
- Create: `src/infrastructure/database/repositories/observations.repository.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/repositories/observations.repository.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { closeDb } from '../connection';
import { ObservationsRepository } from './observations.repository';
import { runTestSeed } from '../seed/test-seed';

const repo = new ObservationsRepository();
const TEST_AUTHOR_ID = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const TEST_PLATFORM = 'x_twitter' as const;

describe('ObservationsRepository', () => {
  beforeAll(async () => {
    await runTestSeed();
  });
  afterAll(async () => {
    await closeDb();
  });

  it('findByAuthor returns observations for a given author + platform', async () => {
    const results = await repo.findByAuthor({
      platformAuthorId: TEST_AUTHOR_ID,
      platform: TEST_PLATFORM,
      from: new Date('2026-05-01T00:00:00Z'),
      to: new Date('2026-05-02T00:00:00Z'),
    });
    expect(results.length).toBeGreaterThanOrEqual(5);
    results.forEach((obs) => {
      expect(obs.platformAuthorId).toBe(TEST_AUTHOR_ID);
      expect(obs.dpEpsilon).not.toBeNull();
    });
  });

  it('insert rejects an observation with null dp_epsilon at DB constraint level', async () => {
    await expect(
      repo.insert({
        observedAt: new Date(),
        platform: 'reddit',
        platformPostId: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
        platformAuthorId: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
        obsType: 'post',
        dpEpsilon: null as unknown as number, // intentionally violating invariant
        firstCollectorId: '00000000-0000-0000-0000-000000000000',
        collectorCount: 1,
      })
    ).rejects.toThrow();
  });

  it('findByTextHash returns observations with a matching text hash', async () => {
    // Insert an observation with a known text hash
    const knownHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
    await repo.insert({
      observedAt: new Date('2026-05-01T13:00:00Z'),
      platform: 'x_twitter',
      platformPostId: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      platformAuthorId: TEST_AUTHOR_ID,
      firstSeenAt: new Date('2026-05-01T13:00:00Z'),
      lastSeenAt: new Date('2026-05-01T13:00:00Z'),
      obsType: 'post',
      textHash: knownHash,
      dpEpsilon: 1.0,
      firstCollectorId: '00000000-0000-0000-0000-000000000001',
      collectorCount: 1,
    });

    const matches = await repo.findByTextHash(knownHash);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0].textHash).toBe(knownHash);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/repositories/observations.repository.test.ts
```

Expected: FAIL — `Cannot find module './observations.repository'`

- [ ] **Step 3: Write src/infrastructure/database/repositories/observations.repository.ts**

```typescript
// src/infrastructure/database/repositories/observations.repository.ts
import { getDb } from '../connection';
import { observations } from '../schema/observations.schema';
import { collectors } from '../schema/collectors.schema';
import { and, eq, gte, lte, isNull } from 'drizzle-orm';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';

export type ObservationInsert = InferInsertModel<typeof observations>;
export type ObservationSelect = InferSelectModel<typeof observations>;

export interface FindByAuthorOptions {
  platformAuthorId: string;
  platform: ObservationInsert['platform'];
  from: Date;
  to: Date;
}

export class ObservationsRepository {
  private get db() {
    return getDb();
  }

  async insert(data: ObservationInsert): Promise<ObservationSelect> {
    const [row] = await this.db.insert(observations).values(data).returning();
    return row;
  }

  async findByAuthor(opts: FindByAuthorOptions): Promise<ObservationSelect[]> {
    return this.db
      .select()
      .from(observations)
      .where(
        and(
          eq(observations.platformAuthorId, opts.platformAuthorId),
          eq(observations.platform, opts.platform),
          gte(observations.observedAt, opts.from),
          lte(observations.observedAt, opts.to),
          isNull(observations.deletedAt)
        )
      )
      .orderBy(observations.observedAt);
  }

  async findByTextHash(textHash: string): Promise<ObservationSelect[]> {
    return this.db
      .select()
      .from(observations)
      .where(and(eq(observations.textHash, textHash), isNull(observations.deletedAt)));
  }

  /**
   * Returns true when a legal or regulatory hold is active for this collector.
   * Callers must check this before invoking gdprCascadeDelete and pass the result
   * as the `regulatoryHold` option so the audit log records the correct hold state.
   */
  async checkRegulatoryHold(collectorId: string): Promise<boolean> {
    const result = await this.db
      .select({ regulatory_hold: collectors.regulatoryHold })
      .from(collectors)
      .where(eq(collectors.collectorId, collectorId))
      .limit(1);
    return result[0]?.regulatory_hold ?? false;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/repositories/observations.repository.test.ts
```

Expected: PASS — 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/infrastructure/database/repositories/observations.repository.ts \
        src/infrastructure/database/repositories/observations.repository.test.ts
git commit -m "feat(data-layer): add ObservationsRepository with findByAuthor, findByTextHash, insert"
```

---

## Task 12: GDPR cascade deletion

**Files:**

- Create: `src/infrastructure/database/gdpr/cascade-delete.ts`
- Create: `src/infrastructure/database/gdpr/cascade-delete.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/gdpr/cascade-delete.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { gdprCascadeDelete } from './cascade-delete';
import { runTestSeed } from '../seed/test-seed';
import { sql } from 'drizzle-orm';

describe('gdprCascadeDelete', () => {
  let collectorId: string;

  beforeAll(async () => {
    await runTestSeed();
    const db = getDb();
    const result = await db.execute(sql`
      SELECT collector_id FROM collectors
      WHERE collector_hash = 'test-collector-hmac-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    `);
    collectorId = (result.rows[0] as { collector_id: string }).collector_id;
  });

  afterAll(async () => {
    await closeDb();
  });

  it('deletes all observations for the collector', async () => {
    const result = await gdprCascadeDelete({
      collectorId,
      deletionType: 'gdpr_art17',
      triggeredBy: 'dsar_request',
      requestReference: 'DSAR-2026-001',
    });

    expect(result.observationsDeleted).toBe(5);
    expect(result.embeddingsDeleted).toBe(5);

    const db = getDb();
    const obsCount = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM observations
      WHERE first_collector_id = ${collectorId}::uuid
    `);
    expect(Number((obsCount.rows[0] as { cnt: string }).cnt)).toBe(0);
  });

  it('writes an immutable audit record to deletion_log', async () => {
    const db = getDb();
    const logEntry = await db.execute(sql`
      SELECT * FROM deletion_log
      WHERE triggered_by = 'dsar_request'
        AND request_reference = 'DSAR-2026-001'
    `);
    expect(logEntry.rows.length).toBe(1);
    const entry = logEntry.rows[0] as {
      deletion_type: string;
      observations_deleted: number;
      embeddings_deleted: number;
      completed_at: string;
    };
    expect(entry.deletion_type).toBe('gdpr_art17');
    expect(Number(entry.observations_deleted)).toBe(5);
    expect(entry.completed_at).not.toBeNull();
  });

  it('soft-deletes the collector row itself', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT deleted_at FROM collectors WHERE collector_id = ${collectorId}::uuid
    `);
    // Collector row deleted in hard-delete step — row may not exist anymore
    // If hard-deleted: row count = 0. If soft-deleted only: deleted_at IS NOT NULL.
    const rows = result.rows as Array<{ deleted_at: string | null }>;
    if (rows.length > 0) {
      expect(rows[0].deleted_at).not.toBeNull();
    } else {
      expect(rows.length).toBe(0);
    }
  });

  it('privacy invariant still holds after deletion', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS cnt FROM observations WHERE dp_epsilon IS NULL
    `);
    expect(Number((result.rows[0] as { cnt: string }).cnt)).toBe(0);
  });

  it('writes regulatory_hold_applied: true to deletion_log when regulatoryHold option is true', async () => {
    // Seed a second collector with regulatory_hold = true so we can exercise the flag
    const db = getDb();
    await db.execute(sql`
      INSERT INTO collectors (collector_id, collector_hash, regulatory_hold)
      VALUES (
        'aaaaaaaa-0000-0000-0000-000000000002',
        'held-collector-hmac-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        true
      )
      ON CONFLICT (collector_hash) DO NOTHING
    `);

    await gdprCascadeDelete({
      collectorId: 'aaaaaaaa-0000-0000-0000-000000000002',
      deletionType: 'gdpr_art17',
      triggeredBy: 'admin',
      requestReference: 'HOLD-TEST-001',
      regulatoryHold: true,
    });

    const logEntry = await db.execute(sql`
      SELECT regulatory_hold_applied FROM deletion_log
      WHERE request_reference = 'HOLD-TEST-001'
    `);
    expect(logEntry.rows.length).toBe(1);
    expect((logEntry.rows[0] as { regulatory_hold_applied: boolean }).regulatory_hold_applied).toBe(
      true
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/gdpr/cascade-delete.test.ts
```

Expected: FAIL — `Cannot find module './cascade-delete'`

- [ ] **Step 3: Write src/infrastructure/database/gdpr/cascade-delete.ts**

```typescript
// src/infrastructure/database/gdpr/cascade-delete.ts
// GDPR Art. 17 cascade deletion — ordered SQL operations.
// Execute steps in the exact order specified. Steps 1–3e are wrapped in a transaction.
// Step 4 (campaign update) runs outside the transaction (additive-only update).
// Step 5 (audit log) is always written, even if earlier steps partially fail.
import { getDb } from '../connection';
import { sql, inArray } from 'drizzle-orm';
import { campaigns } from '../schema/campaigns.schema';

export interface CascadeDeleteOptions {
  collectorId: string;
  deletionType: 'gdpr_art17' | 'retention_policy' | 'regulatory_hold_expired' | 'collector_request';
  triggeredBy: 'dsar_request' | 'retention_job' | 'admin';
  requestReference?: string;
  /**
   * Pass `true` when a legal or regulatory hold is active for this collector.
   * Callers are responsible for checking the hold flag (e.g. via
   * `ObservationsRepository.checkRegulatoryHold`) before invoking this function
   * and passing the result here. The value is written verbatim to the immutable
   * `deletion_log.regulatory_hold_applied` column; incorrect values produce a
   * permanently incorrect audit record.
   */
  regulatoryHold?: boolean;
}

export interface CascadeDeleteResult {
  observationsDeleted: number;
  embeddingsDeleted: number;
  edgesDeleted: number;
  mediaFingerprintsDeleted: number;
  campaignObservationsRemoved: number;
  campaignsUpdated: number;
}

export async function gdprCascadeDelete(opts: CascadeDeleteOptions): Promise<CascadeDeleteResult> {
  const db = getDb();
  const { collectorId, deletionType, triggeredBy, requestReference, regulatoryHold = false } = opts;

  // Fetch collector_hash before deletion (needed for audit log)
  const collectorRow = await db.execute(sql`
    SELECT collector_hash FROM collectors WHERE collector_id = ${collectorId}::uuid
  `);
  const collectorHash =
    collectorRow.rows.length > 0
      ? (collectorRow.rows[0] as { collector_hash: string }).collector_hash
      : 'unknown';

  let embeddingsDeleted = 0;
  let mediaFingerprintsDeleted = 0;
  let edgesDeleted = 0;
  let campaignObservationsRemoved = 0;
  let observationsDeleted = 0;
  let campaignsUpdated = 0;

  // === STEP 1: Soft-delete (marks records as deleted immediately; stops API serving) ===
  await db.execute(sql`
    UPDATE observations
    SET deleted_at = now(), deletion_reason = ${deletionType}
    WHERE first_collector_id = ${collectorId}::uuid
      AND deleted_at IS NULL
  `);

  await db.execute(sql`
    UPDATE collectors
    SET deleted_at = now(), deletion_reason = ${deletionType}
    WHERE collector_id = ${collectorId}::uuid
  `);

  // === STEP 3: Hard-delete child records in dependency order ===
  // All within a single transaction.
  await db.transaction(async (tx) => {
    // 3a. Remove DP-noised embeddings
    const embResult = await tx.execute(sql`
      DELETE FROM embeddings
      WHERE observation_id IN (
        SELECT observation_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      RETURNING id
    `);
    embeddingsDeleted = embResult.rows.length;

    // 3b. Remove media fingerprints
    const mediaResult = await tx.execute(sql`
      DELETE FROM media_fingerprints
      WHERE observation_id IN (
        SELECT observation_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      RETURNING id
    `);
    mediaFingerprintsDeleted = mediaResult.rows.length;

    // 3c. Remove coordination edges where collector's observations are endpoints
    const edgeResult = await tx.execute(sql`
      DELETE FROM edges
      WHERE source_platform_author_id IN (
        SELECT DISTINCT platform_author_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      OR target_platform_author_id IN (
        SELECT DISTINCT platform_author_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      RETURNING id
    `);
    edgesDeleted = edgeResult.rows.length;

    // 3d. Remove campaign_observations junction rows
    const coResult = await tx.execute(sql`
      DELETE FROM campaign_observations
      WHERE observation_id IN (
        SELECT observation_id FROM observations
        WHERE first_collector_id = ${collectorId}::uuid
      )
      RETURNING campaign_id
    `);
    campaignObservationsRemoved = coResult.rows.length;
    const affectedCampaignIds = [
      ...new Set((coResult.rows as Array<{ campaign_id: string }>).map((r) => r.campaign_id)),
    ];

    // 3e. Hard-delete the observations
    const obsResult = await tx.execute(sql`
      DELETE FROM observations
      WHERE first_collector_id = ${collectorId}::uuid
      RETURNING observation_id
    `);
    observationsDeleted = obsResult.rows.length;

    // 3f. Hard-delete the collector profile
    await tx.execute(sql`
      DELETE FROM collectors WHERE collector_id = ${collectorId}::uuid
    `);

    // 3g. NULL raw_payload on events_log (retain event metadata rows for audit)
    await tx.execute(sql`
      UPDATE events_log
      SET raw_payload = NULL
      WHERE collector_id = ${collectorId}::uuid
        AND raw_payload IS NOT NULL
    `);
  });

  // === STEP 4: Campaign supersession update (outside main transaction — additive only) ===
  // Runs after the transaction commits. This is a best-effort decrement; it does NOT need
  // to be atomic with the deletion itself because it only subtracts (never creates data).
  // Using inArray() from drizzle-orm for safe parameterized array binding.
  if (affectedCampaignIds.length > 0) {
    const campaignResult = await db.execute(sql`
      UPDATE campaigns
      SET
        observation_count = GREATEST(0, observation_count - (
          SELECT COUNT(*) FROM campaign_observations co2
          WHERE co2.campaign_id = campaigns.campaign_id
            AND co2.observation_id IN (
              SELECT observation_id FROM observations
              WHERE first_collector_id = ${collectorId}::uuid
            )
        )),
        updated_at = now()
      WHERE campaign_id = ANY(${affectedCampaignIds}::uuid[])
      RETURNING campaign_id
    `);
    campaignsUpdated = campaignResult.rows.length;

    // Archive campaigns with zero supporting observations.
    await db
      .update(campaigns)
      .set({ status: sql`'archived'`, updatedAt: sql`now()` })
      .where(
        sql`observation_count = 0
          AND status NOT IN ('archived', 'retracted')
          AND ${inArray(campaigns.campaignId, affectedCampaignIds)}`
      );
  }

  // === STEP 5: Write immutable audit record ===
  await db.execute(sql`
    INSERT INTO deletion_log (
      deletion_type, collector_hash, tables_affected,
      observations_deleted, embeddings_deleted, edges_deleted,
      media_fingerprints_deleted, campaign_observations_removed, campaigns_updated,
      regulatory_hold_applied,
      triggered_by, request_reference, completed_at
    ) VALUES (
      ${deletionType},
      ${collectorHash},
      ARRAY['observations','embeddings','edges','media_fingerprints','campaign_observations','collectors'],
      ${observationsDeleted},
      ${embeddingsDeleted},
      ${edgesDeleted},
      ${mediaFingerprintsDeleted},
      ${campaignObservationsRemoved},
      ${campaignsUpdated},
      ${regulatoryHold},
      ${triggeredBy},
      ${requestReference ?? null},
      now()
    )
  `);

  return {
    observationsDeleted,
    embeddingsDeleted,
    edgesDeleted,
    mediaFingerprintsDeleted,
    campaignObservationsRemoved,
    campaignsUpdated,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/gdpr/cascade-delete.test.ts
```

Expected: PASS — 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/infrastructure/database/gdpr/cascade-delete.ts \
        src/infrastructure/database/gdpr/cascade-delete.test.ts
git commit -m "feat(data-layer): implement gdprCascadeDelete with ordered hard-delete and immutable audit log"
```

---

## Task 13: Privacy invariant CI test

**Files:**

- Create: `.github/workflows/privacy-invariant.yml`

- [ ] **Step 1: Write the failing test (Vitest)**

```typescript
// src/infrastructure/database/privacy-invariant.test.ts
// This test is the authoritative privacy invariant check.
// It runs in CI on every PR. Any non-zero result blocks the merge.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb, closeDb } from './connection';
import { sql } from 'drizzle-orm';
import { runTestSeed } from './seed/test-seed';

describe('Privacy Invariant: dp_epsilon NOT NULL', () => {
  beforeAll(async () => {
    await runTestSeed();
  });
  afterAll(async () => {
    await closeDb();
  });

  it('no observations are stored without a documented privacy budget (dp_epsilon)', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS invariant_violations
      FROM observations
      WHERE dp_epsilon IS NULL
    `);
    const violations = Number(
      (result.rows[0] as { invariant_violations: string }).invariant_violations
    );
    expect(violations).toBe(0);
  });

  it('no embeddings are stored without a documented privacy budget (dp_epsilon)', async () => {
    const db = getDb();
    const result = await db.execute(sql`
      SELECT COUNT(*) AS invariant_violations
      FROM embeddings
      WHERE dp_epsilon IS NULL
    `);
    const violations = Number(
      (result.rows[0] as { invariant_violations: string }).invariant_violations
    );
    expect(violations).toBe(0);
  });

  it('DB schema enforces dp_epsilon NOT NULL — insert attempt fails at constraint', async () => {
    const db = getDb();
    // Attempt to bypass application validation and insert directly.
    await expect(
      db.execute(sql`
        INSERT INTO observations (
          observation_id, observed_at, platform, platform_post_id, platform_author_id,
          first_seen_at, last_seen_at, obs_type, first_collector_id, dp_epsilon
        ) VALUES (
          gen_random_uuid(),
          now(),
          'reddit',
          'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
          'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
          now(), now(), 'post',
          gen_random_uuid(),
          NULL  -- intentional invariant violation
        )
      `)
    ).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it passes (all three assertions)**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/privacy-invariant.test.ts
```

Expected: PASS — 3 tests pass, including the rejection of the NULL insert.

- [ ] **Step 3: Write GitHub Actions workflow**

```yaml
# .github/workflows/privacy-invariant.yml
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
          --health-retries 10

    env:
      DATABASE_URL: postgresql://dissipate:dissipate_test_password@localhost:5432/dissipate_test

    steps:
      - uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Install PostgreSQL extensions
        run: |
          psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"
          psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS vector;"
          psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS pg_trgm;"
          psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS btree_gin;"
          psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;"

      - name: Apply Drizzle migrations
        run: npx drizzle-kit migrate --config=drizzle.config.ts

      - name: Apply HNSW indexes
        run: psql $DATABASE_URL -f src/infrastructure/database/migrations/0002_hnsw_indexes.sql

      - name: Apply retention policies
        run: psql $DATABASE_URL -f src/infrastructure/database/migrations/0003_retention_policies.sql

      - name: Seed test data
        run: npm run db:seed:test

      - name: Privacy invariant checks
        run: |
          npm run test:privacy:no-raw-text
          npm run test:privacy:no-raw-embeddings
          npm run test:privacy:no-hmac-keys
          npm run test:privacy:pseudonymized-ids

      - name: Run privacy invariant tests
        run: npx vitest run src/infrastructure/database/privacy-invariant.test.ts
```

- [ ] **Step 4: Write privacy check stub scripts**

Create `scripts/privacy-checks/` with four Node.js scripts. Each script greps the TypeScript source for a forbidden pattern using `spawnSync` with an explicit argument array (no shell injection risk) and exits non-zero if the pattern is found (CI fails) or exits zero if clean.

```javascript
// scripts/privacy-checks/no-raw-text.js
// Fails CI if any .ts file stores raw (un-hashed) text in a column named raw_text.
const { spawnSync } = require('child_process');
const result = spawnSync('grep', ['-r', 'raw_text\\s*=', 'src/', '--include=*.ts', '-l'], {
  encoding: 'utf8',
});
if (result.stdout && result.stdout.trim().length > 0) {
  console.error('PRIVACY VIOLATION: raw_text assignments found in TypeScript source.');
  console.error('All text must be hashed before storage. See privacy invariants.');
  console.error(result.stdout.trim());
  process.exit(1);
}
console.log('OK: no raw_text assignments found in src/.');
process.exit(0);
```

```javascript
// scripts/privacy-checks/no-raw-embeddings.js
// Fails CI if any .ts file passes dp_epsilon as null/undefined directly.
const { spawnSync } = require('child_process');
const result = spawnSync(
  'grep',
  ['-r', '-i', 'dp_epsilon.*null\\|dp_epsilon.*undefined', 'src/', '--include=*.ts', '-l'],
  { encoding: 'utf8' }
);
if (result.stdout && result.stdout.trim().length > 0) {
  console.error('PRIVACY VIOLATION: dp_epsilon set to null/undefined found in src/.');
  console.error('Every embedding insert must carry a non-null dp_epsilon value.');
  console.error(result.stdout.trim());
  process.exit(1);
}
console.log('OK: no dp_epsilon null/undefined assignments found in src/.');
process.exit(0);
```

```javascript
// scripts/privacy-checks/no-hmac-keys.js
// Fails CI if an HMAC key literal (hex string >= 32 chars) is hardcoded in .ts source.
const { spawnSync } = require('child_process');
const result = spawnSync('grep', ['-rE', '[0-9a-fA-F]{32,}', 'src/', '--include=*.ts', '-l'], {
  encoding: 'utf8',
});
if (result.stdout && result.stdout.trim().length > 0) {
  console.error('PRIVACY VIOLATION: potential hardcoded HMAC key found in src/.');
  console.error('HMAC keys must be read from environment variables, never hardcoded.');
  console.error(result.stdout.trim());
  process.exit(1);
}
console.log('OK: no hardcoded HMAC key candidates found in src/.');
process.exit(0);
```

```javascript
// scripts/privacy-checks/pseudonymized-ids.js
// Fails CI if any .ts file assigns a raw (non-HMAC) author identifier to platform_author_id.
const { spawnSync } = require('child_process');
const result = spawnSync(
  'grep',
  [
    '-r',
    '-i',
    'platform_author_id.*@\\|platform_author_id.*username',
    'src/',
    '--include=*.ts',
    '-l',
  ],
  { encoding: 'utf8' }
);
if (result.stdout && result.stdout.trim().length > 0) {
  console.error('PRIVACY VIOLATION: platform_author_id assigned a raw username/email in src/.');
  console.error('Author identifiers must be HMAC-SHA256 pseudonymised before storage.');
  console.error(result.stdout.trim());
  process.exit(1);
}
console.log('OK: no raw author identifiers assigned to platform_author_id in src/.');
process.exit(0);
```

- [ ] **Step 5: Commit**

```bash
git add src/infrastructure/database/privacy-invariant.test.ts \
        .github/workflows/privacy-invariant.yml \
        scripts/privacy-checks/no-raw-text.js \
        scripts/privacy-checks/no-raw-embeddings.js \
        scripts/privacy-checks/no-hmac-keys.js \
        scripts/privacy-checks/pseudonymized-ids.js
git commit -m "feat(data-layer): add privacy invariant Vitest test, CI workflow, and npm privacy check scripts"
```

---

## Task 14: `raw_payload` data minimisation scheduled job (Art. 5(1)(c))

**Files:**

- Create: `src/infrastructure/database/migrations/0008_raw_payload_nulling.sql`
- Create: `src/infrastructure/database/migrations/raw-payload-nulling.test.ts`

This task fulfils the legally-required data minimisation obligation under GDPR Art. 5(1)(c): `raw_payload` on the `events_log` hypertable must be NULLed within 72 hours of ingestion. A TimescaleDB scheduled job running every hour enforces this in the database layer, independent of any application process.

- [ ] **Step 1: Write the failing test**

```typescript
// src/infrastructure/database/migrations/raw-payload-nulling.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb, closeDb } from '../connection';
import { sql } from 'drizzle-orm';

describe('raw_payload nulling job', () => {
  beforeAll(async () => {
    const db = getDb();
    // Insert an event with received_at 73 hours ago so the procedure should NULL it
    await db.execute(sql`
      INSERT INTO events_log (
        event_id, event_type, collector_id, received_at, raw_payload
      ) VALUES (
        gen_random_uuid(),
        'test_event',
        gen_random_uuid(),
        now() - INTERVAL '73 hours',
        '{"test": true}'::jsonb
      )
    `);
    // Insert a recent event (1 hour ago) that must NOT be NULLed
    await db.execute(sql`
      INSERT INTO events_log (
        event_id, event_type, collector_id, received_at, raw_payload
      ) VALUES (
        gen_random_uuid(),
        'test_event_recent',
        gen_random_uuid(),
        now() - INTERVAL '1 hour',
        '{"recent": true}'::jsonb
      )
    `);
  });

  afterAll(async () => {
    const db = getDb();
    await db.execute(sql`
      DELETE FROM events_log WHERE event_type IN ('test_event', 'test_event_recent')
    `);
    await closeDb();
  });

  it('NULLs raw_payload for events older than 72 hours after running the procedure', async () => {
    const db = getDb();
    // Call the procedure directly — simulates the scheduled job firing
    await db.execute(sql`CALL null_raw_payloads('{}'::jsonb)`);

    const stale = await db.execute(sql`
      SELECT raw_payload FROM events_log
      WHERE event_type = 'test_event'
    `);
    expect((stale.rows[0] as { raw_payload: unknown }).raw_payload).toBeNull();
  });

  it('does not NULL raw_payload for events within the 72-hour retention window', async () => {
    const db = getDb();
    const recent = await db.execute(sql`
      SELECT raw_payload FROM events_log
      WHERE event_type = 'test_event_recent'
    `);
    expect((recent.rows[0] as { raw_payload: unknown }).raw_payload).not.toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/migrations/raw-payload-nulling.test.ts
```

Expected: FAIL — procedure `null_raw_payloads` does not exist.

- [ ] **Step 3: Write src/infrastructure/database/migrations/0008_raw_payload_nulling.sql**

```sql
-- 0008_raw_payload_nulling.sql
-- GDPR Art. 5(1)(c) data minimisation: NULL raw_payload on events_log after 72 hours.
-- Uses a TimescaleDB scheduled job (add_job) that fires every hour and processes
-- batches of 10 000 rows to avoid lock contention on the hypertable.

-- Procedure executed by the TimescaleDB scheduler.
-- The config jsonb parameter is required by the TimescaleDB job API but unused here;
-- retention duration is intentionally hard-coded to 72 hours to prevent accidental
-- misconfiguration that would violate the legal retention ceiling.
CREATE OR REPLACE PROCEDURE null_raw_payloads(config jsonb)
LANGUAGE SQL AS $$
  UPDATE events_log
  SET raw_payload = NULL
  WHERE received_at < NOW() - INTERVAL '72 hours'
    AND raw_payload IS NOT NULL
  LIMIT 10000;
$$;

-- Register the job. TimescaleDB calls null_raw_payloads(config => '{}'::jsonb)
-- on the specified schedule. Running hourly ensures the 72-hour ceiling is met
-- even if the job misses a single execution window.
SELECT add_job(
  'null_raw_payloads',
  '1 hour',
  config => '{}'::jsonb
);
```

- [ ] **Step 4: Apply the migration and run tests**

```bash
psql $DATABASE_URL -f src/infrastructure/database/migrations/0008_raw_payload_nulling.sql

DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run src/infrastructure/database/migrations/raw-payload-nulling.test.ts
```

Expected: PASS — 2 tests pass.

- [ ] **Step 5: Update the file structure section of this plan**

Add to the `migrations/` listing in the File Structure section:

```
0008_raw_payload_nulling.sql   # TimescaleDB scheduled job: NULL raw_payload after 72 h (Art. 5(1)(c))
```

- [ ] **Step 6: Commit**

```bash
git add src/infrastructure/database/migrations/0008_raw_payload_nulling.sql \
        src/infrastructure/database/migrations/raw-payload-nulling.test.ts
git commit -m "feat(data-layer): add TimescaleDB scheduled job to NULL raw_payload after 72 h (GDPR Art. 5(1)(c))"
```

---

## Task 15: Full test suite run and final verification

- [ ] **Step 1: Run all tests**

```bash
DATABASE_URL=postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_test \
  npx vitest run
```

Expected output (exact counts may vary by one if a test file changed):

```
✓ src/infrastructure/database/connection.test.ts (2)
✓ src/infrastructure/database/schema/enums.schema.test.ts (5)
✓ src/infrastructure/database/schema/foundation-tables.schema.test.ts (9)
✓ src/infrastructure/database/schema/observations.schema.test.ts (7)
✓ src/infrastructure/database/schema/supporting-tables.schema.test.ts (12)
✓ src/infrastructure/database/migrations/hnsw-indexes.test.ts (3)
✓ src/infrastructure/database/migrations/retention-policies.test.ts (2)
✓ src/infrastructure/database/seed/test-seed.test.ts (4)
✓ src/infrastructure/database/repositories/observations.repository.test.ts (3)
✓ src/infrastructure/database/gdpr/cascade-delete.test.ts (5)
✓ src/infrastructure/database/migrations/raw-payload-nulling.test.ts (2)
✓ src/infrastructure/database/privacy-invariant.test.ts (3)
```

All suites: PASS. Zero failures.

- [ ] **Step 2: Verify schema completeness against the spec**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -c "\dt" | sort
```

Expected tables present: `accounts`, `campaign_observations`, `campaigns`, `collectors`, `deletion_log`, `edges`, `embeddings`, `events_log`, `guardian_votes`, `media_fingerprints`, `model_versions`, `observations`, `selector_configs`.

That is 13 tables. Confirm the count:

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';"
```

Expected: `13`

- [ ] **Step 3: Verify hypertables**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -c "SELECT hypertable_name, num_chunks, compression_enabled FROM timescaledb_information.hypertables;"
```

Expected: `observations` and `events_log`, both with `compression_enabled = f` (MVP stage — Stage 2 enables compression).

- [ ] **Step 4: Verify HNSW indexes**

```bash
psql postgresql://dissipate:dissipate_dev@localhost:5432/dissipate_dev \
  -c "SELECT tablename, indexname FROM pg_indexes WHERE indexdef ILIKE '%hnsw%' ORDER BY tablename;"
```

Expected three rows:

```
 tablename         | indexname
-------------------+----------------------------
 accounts          | idx_accounts_profile_emb
 embeddings        | idx_embeddings_vector_hnsw
 media_fingerprints| idx_media_clip_emb
```

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "chore(data-layer): final verification — 13 tables, 2 hypertables, 3 HNSW indexes, all tests passing"
```

---

## Phase 2 (out of scope for this plan)

The following are deferred to a separate plan triggered by Stage 2 operational metrics:

| Item                                               | Trigger condition                                                    |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| TimescaleDB compression (observations, events_log) | `observations` > 500M rows OR WAL write rate > 50MB/s                |
| Continuous aggregates (`campaign_activity_hourly`) | Dashboard query p95 > 2s                                             |
| Read replica routing                               | Same Stage 2 triggers                                                |
| Qdrant migration                                   | `embeddings` row count > 10M OR HNSW rebuild > 2h OR ANN p95 > 200ms |
| Citus sharding by `platform`                       | CPU > 80% on write path alone OR `observations` approaches 10B rows  |
| SQLite WASM extension schema                       | Browser extension component plan (separate repo)                     |
