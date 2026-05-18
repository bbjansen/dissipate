import { pgTable, uuid, timestamp, real, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const trustScoreHistory = pgTable('trust_score_history', {
  history_id:    uuid('history_id').defaultRandom().primaryKey(),
  collector_id:  uuid('collector_id').notNull(),
  trust_signal:  real('trust_signal').notNull(),
  computed_at:   timestamp('computed_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  collectorIdx: index('idx_trust_history_collector').on(table.collector_id, table.computed_at),
}));
