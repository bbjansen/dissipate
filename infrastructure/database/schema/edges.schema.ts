import {
  pgTable, uuid, timestamp, text, real, index, primaryKey,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const edges = pgTable('edges', {
  edge_id:              uuid('edge_id').defaultRandom().notNull(),
  source_author_id:     text('source_author_id').notNull(),
  target_author_id:     text('target_author_id').notNull(),
  edge_type:            text('edge_type').notNull(),
  weight:               real('weight').notNull().default(1.0),
  observed_at:          timestamp('observed_at', { withTimezone: true }).notNull(),
  platform:             text('platform').notNull(),
  observation_id:       uuid('observation_id'),
  confidence:           real('confidence'),
  created_at:           timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  pk:             primaryKey({ columns: [table.edge_id, table.observed_at] }),
  sourceIdx:      index('idx_edges_source').on(table.source_author_id, table.observed_at),
  targetIdx:      index('idx_edges_target').on(table.target_author_id, table.observed_at),
  typeIdx:        index('idx_edges_type').on(table.edge_type, table.observed_at),
}));
