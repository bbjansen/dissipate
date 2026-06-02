// src/infrastructure/database/schema/accounts.schema.ts
import {
  pgTable, uuid, text, timestamp, integer, real, decimal, index,
} from 'drizzle-orm/pg-core';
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

    // Temporal-features (written by services/temporal-features/worker.py).
    // Shannon entropy of posting interval distribution and cascade propagation
    // metrics. Added to runtime schema in 3ef9dfd / 16d7d31 and backfilled to
    // the DB in migration 0017_accounts_temporal_features.sql.
    entropy: real('entropy'),
    cascadeDepthAvg: real('cascade_depth_avg'),
    cascadeSpeedAvg: real('cascade_speed_avg'),
    freshnessScore: real('freshness_score'),
    overlapScore: real('overlap_score'),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }),

    lastScoredAt: timestamp('last_scored_at', { withTimezone: true }),

    // 128-dim DP-noised behavioral embedding for cross-platform identity resolution.
    // HNSW index is created in migration 0006_hnsw_indexes.ts (not declared here;
    // Drizzle cannot express HNSW WITH params in schema DSL).
    profileEmbedding: vector('profile_embedding', 128),

    // GDPR soft-delete
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletionReason: text('deletion_reason'),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
  },
  (table) => [
    index('idx_accounts_platform_author').on(table.platform, table.platformAuthorId),
    index('idx_accounts_trust_score').on(table.trustScoreCurrent),
    index('idx_accounts_deleted')
      .on(table.deletedAt)
      .where(sql`deleted_at IS NOT NULL`),
    index('idx_accounts_last_seen').on(table.lastSeenAt),
  ],
);
