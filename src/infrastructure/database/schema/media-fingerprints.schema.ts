// src/infrastructure/database/schema/media-fingerprints.schema.ts
import {
  pgTable, uuid, text, timestamp, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { vector } from './_vector';

export const mediaFingerprints = pgTable(
  'media_fingerprints',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // References observations.observation_id. No FK: hypertable composite PK.
    observationId: uuid('observation_id').notNull(),

    // NULLed after observation deletion to comply with data minimisation.
    // The fingerprint columns themselves are retained until the observation is deleted.
    mediaUrl: text('media_url'),

    // Perceptual hash — 64-bit hex string for exact / near-duplicate detection.
    pHash: text('p_hash'),

    // 512-dim CLIP ViT-B/32 visual embedding. HNSW index in migration 0006.
    clipEmbedding: vector('clip_embedding', 512),

    mediaType: text('media_type').notNull(),  // 'image' | 'video' | 'audio'
    fingerprintedAt: timestamp('fingerprinted_at', { withTimezone: true }).notNull().default(sql`now()`),
  },
  (table) => ({
    idxObservation: index('idx_media_fp_observation').on(table.observationId),
    idxPHash: index('idx_media_fp_phash').using('hash').on(table.pHash),
    // HNSW index on clipEmbedding created via raw SQL in migration 0006.
  }),
);
