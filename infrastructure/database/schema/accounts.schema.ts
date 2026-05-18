import {
  pgTable, uuid, timestamp, text, integer, real, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const accounts = pgTable('accounts', {
  account_id:           uuid('account_id').defaultRandom().primaryKey(),
  platform:             text('platform').notNull(),
  platform_author_id:   text('platform_author_id').notNull(),
  first_seen_at:        timestamp('first_seen_at', { withTimezone: true }).notNull().default(sql`now()`),
  last_seen_at:         timestamp('last_seen_at', { withTimezone: true }).notNull().default(sql`now()`),
  observation_count:    integer('observation_count').notNull().default(0),
  platform_created_at:  timestamp('platform_created_at', { withTimezone: true }),
  followers:            integer('followers'),
  following:            integer('following'),

  // Scores
  bot_score:            real('bot_score'),
  coordination_score:   real('coordination_score'),
  trust_weight:         real('trust_weight'),

  // Cluster membership
  community_id:         text('community_id'),
  cross_platform_cluster_id: text('cross_platform_cluster_id'),

  created_at:           timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:           timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  platformAuthorUq:   index('uq_accounts_platform_author').on(table.platform, table.platform_author_id),
  botScoreIdx:        index('idx_accounts_bot_score').on(table.bot_score),
  communityIdx:       index('idx_accounts_community').on(table.community_id),
}));
