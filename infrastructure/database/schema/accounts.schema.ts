import { pgTable, uuid, text, timestamp, integer, real, decimal, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';

export const accounts = pgTable('accounts', {
  id:                   uuid('id').primaryKey().defaultRandom(),
  platform_author_id:   text('platform_author_id').notNull().unique(),
  platform:             platformTypeEnum('platform').notNull(),
  first_seen_at:        timestamp('first_seen_at', { withTimezone: true }).notNull(),
  last_seen_at:         timestamp('last_seen_at', { withTimezone: true }).notNull(),
  observation_count:    integer('observation_count').notNull().default(0),
  trust_score_current:  decimal('trust_score_current', { precision: 5, scale: 4 }),
  automation_score:     real('automation_score'),
  coordination_score:   real('coordination_score'),
  posting_regularity:   real('posting_regularity'),
  avg_post_interval_s:  integer('avg_post_interval_s'),
  burst_score:          real('burst_score'),
  entropy:              real('entropy'),
  cascade_depth_avg:    real('cascade_depth_avg'),
  cascade_speed_avg:    real('cascade_speed_avg'),
  freshness_score:      real('freshness_score'),
  overlap_score:        real('overlap_score'),
  last_active_at:       timestamp('last_active_at', { withTimezone: true }),
  last_scored_at:       timestamp('last_scored_at', { withTimezone: true }),
  deleted_at:           timestamp('deleted_at', { withTimezone: true }),
  deletion_reason:      text('deletion_reason'),
  created_at:           timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:           timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  platformAuthorIdx:  index('idx_accounts_platform_author').on(table.platform, table.platform_author_id),
  lastSeenIdx:        index('idx_accounts_last_seen').on(table.last_seen_at),
  trustScoreIdx:      index('idx_accounts_trust_score').on(table.trust_score_current),
}));
