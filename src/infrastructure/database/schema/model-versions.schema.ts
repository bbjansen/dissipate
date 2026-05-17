// src/infrastructure/database/schema/model-versions.schema.ts
import {
  pgTable, uuid, text, timestamp, integer, boolean, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const modelVersions = pgTable(
  'model_versions',
  {
    modelVersionId: uuid('model_version_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),

    modelName: text('model_name').notNull(),    // e.g. 'bot-scorer-v2'
    modelType: text('model_type').notNull(),    // 'bot_scorer' | 'narrative_clusterer' | 'embedding'
    version: text('version').notNull(),         // semantic version
    active: boolean('active').notNull().default(false),

    artifactUri: text('artifact_uri').notNull(),
    // SHA-256 of weights file for integrity verification
    artifactHash: text('artifact_hash').notNull(),
    artifactSizeBytes: integer('artifact_size_bytes'),

    trainedAt: timestamp('trained_at', { withTimezone: true }),
    trainingDatasetRef: text('training_dataset_ref'),
    trainingObservationCount: integer('training_observation_count'),

    validationMetrics: text('validation_metrics').$type<Record<string, number>>(),

    deployedAt: timestamp('deployed_at', { withTimezone: true }),
    deployedBy: text('deployed_by'),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    retiredReason: text('retired_reason'),
  },
  (table) => ({
    idxActive: index('idx_model_versions_active')
      .on(table.modelName, table.active)
      .where(sql`active = true`),
    uqModelVersion: { columns: [table.modelName, table.version] },
    idxByType: index('idx_model_versions_type').on(table.modelType, table.createdAt),
  }),
);
