// src/infrastructure/database/schema/events-log.schema.ts
import {
  pgTable, uuid, text, timestamp, integer, smallint, boolean, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { platformTypeEnum } from './enums.schema';

export const eventsLog = pgTable(
  'events_log',
  {
    // Composite PK: event_id + received_at (TimescaleDB partition key requirement)
    eventId: uuid('event_id').defaultRandom().notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().default(sql`now()`),

    collectorId: uuid('collector_id').notNull(),
    platform: platformTypeEnum('platform').notNull(),
    // HMAC-pseudonymized platform post ID
    platformPostId: text('platform_post_id').notNull(),

    eventType: text('event_type').notNull(),
    // e.g. 'observation_submitted' | 'observation_deduplicated' | 'campaign_state_change'
    //      'model_retrain_triggered' | 'gdpr_deletion_started' | 'analyst_decision'

    // SHA-256 of raw payload (hex) — used for deduplication
    payloadHash: text('payload_hash').notNull(),
    payloadSize: integer('payload_size').notNull(),
    deduplicated: boolean('deduplicated').notNull().default(false),
    observationId: uuid('observation_id'),  // null if rejected or not yet processed
    processingMs: integer('processing_ms'),

    collectorOverlap: smallint('collector_overlap').default(0),

    // Raw payload retained 72 hours, then NULLed in-place (ADR-014).
    // Event metadata rows are NEVER deleted — they are the audit trail.
    rawPayload: text('raw_payload').$type<Record<string, unknown> | null>(),
  },
  (table) => ({
    pk: { columns: [table.eventId, table.receivedAt] },
    idxCollector: index('idx_events_collector').on(table.collectorId, table.receivedAt),
    idxPlatformPost: index('idx_events_platform_post')
      .on(table.platform, table.platformPostId, table.receivedAt),
    idxPayloadHash: index('idx_events_payload_hash').using('hash').on(table.payloadHash),
    idxEventType: index('idx_events_type').on(table.eventType, table.receivedAt),
  }),
);
