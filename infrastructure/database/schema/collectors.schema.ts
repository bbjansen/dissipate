import { pgTable, uuid, timestamp, text, boolean,
         integer, real, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const collectors = pgTable('collectors', {
  collector_id:             uuid('collector_id').defaultRandom().primaryKey(),
  created_at:               timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:               timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
  collector_hash:           text('collector_hash').notNull(),
  display_name:             text('display_name'),
  trust_tier:               text('trust_tier').notNull().default('unverified'),
  trust_score:              real('trust_score').notNull().default(0.5),
  trust_updated_at:         timestamp('trust_updated_at', { withTimezone: true }),
  total_submissions:        integer('total_submissions').default(0),
  accepted_submissions:     integer('accepted_submissions').default(0),
  rejected_submissions:     integer('rejected_submissions').default(0),
  unique_observations:      integer('unique_observations').default(0),
  acceptance_rate:          real('acceptance_rate').default(0.5),
  consistency_score:        real('consistency_score').default(0.5),
  freshness_score:          real('freshness_score').default(0.5),
  overlap_score:            real('overlap_score').default(0),
  extension_version:        text('extension_version'),
  last_active_at:           timestamp('last_active_at', { withTimezone: true }),
  active:                   boolean('active').default(true),
  deleted_at:               timestamp('deleted_at', { withTimezone: true }),
  deletion_reason:          text('deletion_reason'),
  consecutive_anomalies:    integer('consecutive_anomalies').notNull().default(0),
  days_below_threshold:     integer('days_below_threshold').notNull().default(0),
  regulatory_hold:          boolean('regulatory_hold').notNull().default(false),
}, (table) => ({
  hashUq:      uniqueIndex('collectors_collector_hash_unique').on(table.collector_hash),
  trustIdx:    index('idx_collectors_trust').on(table.trust_tier, table.trust_score),
  activeIdx:   index('idx_collectors_active').on(table.last_active_at),
}));
