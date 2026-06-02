// src/infrastructure/database/schema/collectors.schema.ts
import {
  pgTable, uuid, text, timestamp, integer, real, boolean, decimal, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum, trustTierEnum } from './enums.schema';

export const collectors = pgTable(
  'collectors',
  {
    collectorId: uuid('collector_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),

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
    acceptanceRate: real('acceptance_rate').default(0.5),

    platformsCovered: platformTypeEnum('platforms_covered').array().default(sql`'{}'`),
    primaryPlatform: platformTypeEnum('primary_platform'),

    avgLatencyMs: real('avg_latency_ms'),
    consistencyScore: real('consistency_score').default(0.5),
    freshnessScore: real('freshness_score').default(0.5),
    overlapScore: real('overlap_score').default(0.0),

    // HMAC key metadata. Key material lives in KMS — never stored here.
    hmacKeyVersion: text('hmac_key_version'),
    hmacKeyRotatedAt: timestamp('hmac_key_rotated_at', { withTimezone: true }),

    // Optional per-collector DP epsilon cap (per UTC day). NULL means use the
    // global default `DP_EPSILON_DAILY_CAP`. Enforced by the ingestion budget
    // service together with `dp_epsilon_ledger`.
    dpEpsilonDailyCap: decimal('dp_epsilon_daily_cap', { precision: 14, scale: 6 }),

    // HMAC-with-pepper lookup hash of the collector's API key
    // (HMAC-SHA256(API_KEY_LOOKUP_PEPPER, raw_key)). Replaces the legacy
    // SHA-256-only `api_key_hash` column (Finding #12). Indexed for O(1) lookup;
    // the server-side pepper means rainbow-table attacks against a leaked DB
    // dump are computationally infeasible without the pepper as well.
    apiKeyLookupHash: text('api_key_lookup_hash'),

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
  (table) => [
    index('idx_collectors_trust').on(table.trustTier, table.trustScore),
    index('idx_collectors_active')
      .on(table.lastActiveAt)
      .where(sql`active = true`),
    index('idx_collectors_overlap')
      .on(table.overlapScore)
      .where(sql`overlap_score > 0.5`),
    index('idx_collectors_platforms').using('gin', table.platformsCovered),
    index('idx_collectors_deleted')
      .on(table.deletedAt)
      .where(sql`deleted_at IS NOT NULL`),
  ],
);
