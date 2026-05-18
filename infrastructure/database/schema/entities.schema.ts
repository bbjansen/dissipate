import { pgTable, uuid, text, timestamp, integer, real, jsonb, index, primaryKey } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const entities = pgTable('entities', {
  entity_id:      uuid('entity_id').defaultRandom().primaryKey(),
  entity_type:    text('entity_type').notNull(),
  name:           text('name').notNull(),
  normalized:     text('normalized'),
  aliases:        text('aliases').array(),
  first_seen_at:  timestamp('first_seen_at', { withTimezone: true }),
  last_seen_at:   timestamp('last_seen_at', { withTimezone: true }),
  mention_count:  integer('mention_count').default(0),
  metadata:       jsonb('metadata'),
  created_at:     timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  typeIdx:          index('idx_entities_type').on(table.entity_type),
  mentionCountIdx:  index('idx_entities_mention_count').on(table.mention_count),
  normalizedIdx:    index('idx_entities_normalized').on(table.normalized),
}));

export const entityMentions = pgTable('entity_mentions', {
  observation_id: uuid('observation_id').notNull(),
  entity_id:      uuid('entity_id').notNull(),
  mention_type:   text('mention_type'),
  confidence:     real('confidence'),
  created_at:     timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  pk:             primaryKey({ columns: [table.observation_id, table.entity_id] }),
  entityIdx:      index('idx_entity_mentions_entity').on(table.entity_id),
  observationIdx: index('idx_entity_mentions_observation').on(table.observation_id),
}));

export const campaignEntities = pgTable('campaign_entities', {
  campaign_id:    uuid('campaign_id').notNull(),
  entity_id:      uuid('entity_id').notNull(),
  role:           text('role'),
  mention_count:  integer('mention_count').default(0),
}, (table) => ({
  pk:           primaryKey({ columns: [table.campaign_id, table.entity_id] }),
  entityIdx:    index('idx_campaign_entities_entity').on(table.entity_id),
  campaignIdx:  index('idx_campaign_entities_campaign').on(table.campaign_id),
}));
