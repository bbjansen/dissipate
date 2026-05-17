// src/infrastructure/database/schema/deletion-log.schema.ts
// Immutable GDPR erasure audit trail. This table has NO application-level delete path.
// PostgreSQL role used by the application has no DELETE privilege on this table.
import {
  pgTable, uuid, text, timestamp, integer, boolean, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const deletionLog = pgTable(
  'deletion_log',
  {
    deletionId: uuid('deletion_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),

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
  }),
);
