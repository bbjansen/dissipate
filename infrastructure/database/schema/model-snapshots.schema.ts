import {
  pgTable, uuid, timestamp, text, boolean, real, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const modelSnapshots = pgTable('model_snapshots', {
  snapshot_id:        uuid('snapshot_id').defaultRandom().primaryKey(),
  model_type:         text('model_type').notNull(),
  checkpoint_at:      timestamp('checkpoint_at', { withTimezone: true }).notNull(),
  weights_location:   text('weights_location').notNull(),
  validation_f1:      real('validation_f1').notNull(),
  is_active:          boolean('is_active').notNull().default(false),
  created_at:         timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  modelTypeIdx:   index('idx_model_snapshots_model_type').on(table.model_type),
  activeIdx:      index('idx_model_snapshots_active').on(table.model_type, table.is_active),
}));
