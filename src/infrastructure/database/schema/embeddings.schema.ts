// src/infrastructure/database/schema/embeddings.schema.ts
import {
  pgTable, uuid, text, timestamp, decimal, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { vector } from './_vector';

// Separate non-hypertable for HNSW ANN search. HNSW indexes are incompatible with
// TimescaleDB columnstore compression. Embeddings are cross-time queries; hypertable
// chunk boundaries would fragment the HNSW graph.
export const embeddings = pgTable(
  'embeddings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // References observations.observation_id. No FK: hypertable has composite PK.
    // Deleted before parent observation in GDPR cascade.
    observationId: uuid('observation_id').notNull(),

    // 384-dim DP-noised sentence embedding (all-MiniLM-L6-v2 / bge-small-en).
    // HNSW index created in migration 0006_hnsw_indexes.ts.
    embeddingVector: vector('embedding_vector', 384),

    // PRIVACY INVARIANT: dp_epsilon IS NOT NULL.
    // Records the DP epsilon used when noising this embedding before storage.
    dpEpsilon: decimal('dp_epsilon', { precision: 10, scale: 4 }).notNull(),

    modelVersion: text('model_version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  },
  (table) => ({
    idxObservation: index('idx_embeddings_observation').on(table.observationId),
    idxModel: index('idx_embeddings_model').on(table.modelVersion),
    // HNSW index on embeddingVector is created via raw SQL in migration 0006 — not here.
  }),
);
