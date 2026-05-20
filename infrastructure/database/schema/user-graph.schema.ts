import { pgTable, uuid, text, timestamp, smallint, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';

export const userGraph = pgTable('user_graph', {
  id:                uuid('id').primaryKey().defaultRandom(),
  user_id:           uuid('user_id').notNull(),
  platform:          platformTypeEnum('platform').notNull(),
  target_author_id:  text('target_author_id').notNull(),
  relationship:      text('relationship').notNull(),  // 'follows' | 'followed_by' | 'interaction'
  discovered_at:     timestamp('discovered_at', { withTimezone: true }).notNull().default(sql`now()`),
  hop_depth:         smallint('hop_depth').notNull().default(0),
  source:            text('source').notNull().default('graph_sync'),  // 'graph_sync' | 'extension' | 'passive'
}, (table) => ({
  userTargetIdx:        uniqueIndex('idx_user_graph_user_target').on(table.user_id, table.target_author_id),
  targetAuthorIdx:      index('idx_user_graph_target_author').on(table.target_author_id),
  userRelationshipIdx:  index('idx_user_graph_user_relationship').on(table.user_id, table.relationship),
}));
