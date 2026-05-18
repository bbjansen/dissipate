import { pgTable, bigserial, text, real, timestamp, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const accountScoreSnapshots = pgTable('account_score_snapshots', {
  id:                 bigserial('id', { mode: 'number' }).primaryKey(),
  platform_author_id: text('platform_author_id').notNull(),
  automation_score:   real('automation_score').notNull(),
  coordination_score: real('coordination_score').notNull(),
  computed_at:        timestamp('computed_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  authorIdx: index('idx_score_snapshots_author').on(table.platform_author_id, table.computed_at),
}));
