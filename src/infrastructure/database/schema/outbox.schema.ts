// src/infrastructure/database/schema/outbox.schema.ts
import { pgTable, uuid, timestamp, text, integer, jsonb } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const outbox = pgTable('outbox', {
  outboxId:    uuid('outbox_id').defaultRandom().primaryKey(),
  createdAt:   timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  exchange:    text('exchange').notNull(),
  routingKey:  text('routing_key').notNull(),
  payload:     jsonb('payload').notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  attempts:    integer('attempts').notNull().default(0),
  lastError:   text('last_error'),
});
