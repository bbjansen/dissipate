import {
  pgTable, uuid, timestamp, text, integer, real, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const accounts = pgTable('accounts', {
  id:                   uuid('id').defaultRandom().primaryKey(),
  platform_author_id:   text('platform_author_id').notNull(),
  platform:             text('platform').notNull(),
  first_seen_at:        timestamp('first_seen_at', { withTimezone: true }).notNull(),
  last_seen_at:         timestamp('last_seen_at', { withTimezone: true }).notNull(),
  observation_count:    integer('observation_count').notNull().default(0),
  trust_score_current:  real('trust_score_current'),
  automation_score:     real('automation_score'),
  coordination_score:   real('coordination_score'),
  posting_regularity:   real('posting_regularity'),
  avg_post_interval_s:  integer('avg_post_interval_s'),
  burst_score:          real('burst_score'),
  last_scored_at:       timestamp('last_scored_at', { withTimezone: true }),
  deleted_at:           timestamp('deleted_at', { withTimezone: true }),
  deletion_reason:      text('deletion_reason'),
  created_at:           timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:           timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  platformAuthorUq:   index('uq_accounts_platform_author').on(table.platform_author_id),
  automationScoreIdx: index('idx_accounts_automation_score').on(table.automation_score),
}));
