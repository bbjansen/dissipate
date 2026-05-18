import { pgTable, uuid, timestamp, text, boolean,
         integer, smallint, jsonb, index, primaryKey } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const events = pgTable('events_log', {
  event_id:          uuid('event_id').defaultRandom().notNull(),
  received_at:       timestamp('received_at', { withTimezone: true }).notNull().default(sql`now()`),
  collector_id:      uuid('collector_id').notNull(),
  platform:          text('platform').notNull(),
  platform_post_id:  text('platform_post_id').notNull(),
  event_type:        text('event_type').notNull(),
  payload_hash:      text('payload_hash').notNull(),
  payload_size:      integer('payload_size').notNull(),
  deduplicated:      boolean('deduplicated').notNull().default(false),
  observation_id:    uuid('observation_id'),
  processing_ms:     integer('processing_ms'),
  collector_overlap: smallint('collector_overlap').default(0),
  raw_payload:       jsonb('raw_payload'),
}, (table) => ({
  pk:             primaryKey({ columns: [table.event_id, table.received_at] }),
  collectorIdx:   index('idx_events_collector').on(table.collector_id, table.received_at),
  payloadHashIdx: index('idx_events_payload_hash').using('hash', table.payload_hash),
}));
