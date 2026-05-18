import { pgTable, uuid, timestamp, real, text, primaryKey } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const campaignObservations = pgTable('campaign_observations', {
  campaign_id:      uuid('campaign_id').notNull(),
  observation_id:   uuid('observation_id').notNull(),
  added_at:         timestamp('added_at', { withTimezone: true }).notNull().default(sql`now()`),
  collector_id:     text('collector_id'),
  trust_weight:     real('trust_weight'),
  layer1_flags:     text('layer1_flags').array().default(sql`'{}'`),
}, (table) => ({
  pk: primaryKey({ columns: [table.campaign_id, table.observation_id] }),
}));
