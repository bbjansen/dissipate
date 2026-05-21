import { pgTable, uuid, text, timestamp, smallint, integer, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';

export const userGraph = pgTable('user_graph', {
  id:                uuid('id').primaryKey().defaultRandom(),
  user_id:           uuid('user_id').notNull(),
  platform:          platformTypeEnum('platform').notNull(),
  target_author_id:  text('target_author_id').notNull(),
  target_screen_name: text('target_screen_name'),
  target_followers:  integer('target_followers'),
  target_following:  integer('target_following'),
  target_created_at: timestamp('target_created_at', { withTimezone: true }),
  relationship:      text('relationship').notNull(),
  discovered_at:     timestamp('discovered_at', { withTimezone: true }).notNull().default(sql`now()`),
  hop_depth:         smallint('hop_depth').notNull().default(0),
  source:            text('source').notNull().default('graph_sync'),
}, (table) => ({
  userTargetUniq:    uniqueIndex('uq_user_graph_user_target').on(table.user_id, table.target_author_id),
  targetAuthorIdx:   index('idx_user_graph_target_author').on(table.target_author_id),
  userRelIdx:        index('idx_user_graph_user_rel').on(table.user_id, table.relationship),
}));
