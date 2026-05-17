import { pgTable, uuid, timestamp, text, integer, jsonb } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const outbox = pgTable('outbox', {
  outbox_id:    uuid('outbox_id').defaultRandom().primaryKey(),
  created_at:   timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  exchange:     text('exchange').notNull(),
  routing_key:  text('routing_key').notNull(),
  payload:      jsonb('payload').notNull(),
  published_at: timestamp('published_at', { withTimezone: true }),
  attempts:     integer('attempts').notNull().default(0),
  last_error:   text('last_error'),
});
