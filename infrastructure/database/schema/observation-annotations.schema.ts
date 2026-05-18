import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const observationAnnotations = pgTable('observation_annotations', {
  id:              uuid('id').defaultRandom().primaryKey(),
  observation_id:  uuid('observation_id').notNull(),
  campaign_id:     uuid('campaign_id'),
  author_id:       uuid('author_id').notNull(),
  author_role:     text('author_role').notNull(),
  content:         text('content').notNull(),
  tag:             text('tag'),
  created_at:      timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  observationIdx:  index('idx_annotations_observation').on(table.observation_id, table.created_at),
  campaignIdx:     index('idx_annotations_campaign').on(table.campaign_id),
  authorIdx:       index('idx_annotations_author').on(table.author_id),
  tagIdx:          index('idx_annotations_tag').on(table.tag),
}));
