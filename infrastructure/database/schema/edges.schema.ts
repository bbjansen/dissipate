import { pgTable, uuid, text, timestamp, decimal, real, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum, edgeTypeEnum } from './enums.schema';

export const edges = pgTable('edges', {
  id:                         uuid('id').primaryKey().defaultRandom(),
  source_platform_author_id:  text('source_platform_author_id').notNull(),
  target_platform_author_id:  text('target_platform_author_id').notNull(),
  platform:                   platformTypeEnum('platform').notNull(),
  edge_type:                  edgeTypeEnum('edge_type').notNull(),
  weight:                     decimal('weight', { precision: 8, scale: 6 }).notNull(),
  window_start:               timestamp('window_start', { withTimezone: true }).notNull(),
  window_end:                 timestamp('window_end', { withTimezone: true }).notNull(),
  ccm_score:                  real('ccm_score'),
  campaign_id:                uuid('campaign_id'),
  created_at:                 timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  sourceIdx:          index('idx_edges_source').on(table.source_platform_author_id, table.created_at),
  targetIdx:          index('idx_edges_target').on(table.target_platform_author_id, table.created_at),
  typeIdx:            index('idx_edges_type').on(table.edge_type, table.created_at),
  windowIdx:          index('idx_edges_window').on(table.window_start, table.window_end),
}));
