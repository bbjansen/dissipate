import { pgTable, uuid, timestamp, text, integer, real, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const featureCentroids = pgTable('feature_centroids', {
  centroid_id:        uuid('centroid_id').defaultRandom().primaryKey(),
  narrative_cluster:  text('narrative_cluster'),
  feature_vector:     real('feature_vector').array().notNull(),
  observation_count:  integer('observation_count').notNull().default(0),
  updated_at:         timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  clusterUq: uniqueIndex('uq_feature_centroids_cluster').on(table.narrative_cluster),
}));
