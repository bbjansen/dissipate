import {
  pgTable, pgEnum, uuid, timestamp, text, boolean,
  integer, numeric, jsonb, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const campaignStateEnum = pgEnum('campaign_state', [
  'candidate',
  'detected',
  'under_review',
  'confirmed',
  'disputed',
  'retracted',
  'archived',
]);

export const coordinationTypeEnum = pgEnum('coordination_type', [
  'temporal_co_action',
  'co_tweet',
  'co_link',
  'co_reply',
  'burst',
  'account_age_cluster',
  'media_fingerprint',
  'cross_platform_identity',
  'narrative_cluster',
]);

export const campaigns = pgTable('campaigns', {
  id:                       uuid('id').defaultRandom().primaryKey(),
  slug:                     text('slug').notNull().unique(),

  // Temporal extent
  first_seen:               timestamp('first_seen', { withTimezone: true }).notNull(),
  last_seen:                timestamp('last_seen', { withTimezone: true }).notNull(),
  peak_activity_at:         timestamp('peak_activity_at', { withTimezone: true }),
  duration_hours:           numeric('duration_hours', { precision: 10, scale: 2 }),

  // Scope
  platforms:                text('platforms').array().notNull(),
  coordination_types:       text('coordination_types').array().notNull(),
  member_count:             integer('member_count').notNull().default(0),

  // Confidence breakdown
  confidence_score:         numeric('confidence_score', { precision: 5, scale: 4 }).notNull().default('0'),
  confidence_structural:    numeric('confidence_structural', { precision: 5, scale: 4 }).notNull().default('0'),
  confidence_temporal:      numeric('confidence_temporal', { precision: 5, scale: 4 }).notNull().default('0'),
  confidence_content:       numeric('confidence_content', { precision: 5, scale: 4 }).notNull().default('0'),
  confidence_behavioral:    numeric('confidence_behavioral', { precision: 5, scale: 4 }).notNull().default('0'),
  ccm_applied:              boolean('ccm_applied').notNull().default(false),
  ccm_causal_confirmed:     boolean('ccm_causal_confirmed').notNull().default(false),

  // Lifecycle
  state:                    campaignStateEnum('state').notNull().default('candidate'),
  state_changed_at:         timestamp('state_changed_at', { withTimezone: true }).notNull().default(sql`now()`),
  analyst_id:               uuid('analyst_id'),

  // Narrative
  primary_narratives:       text('primary_narratives').array().default(sql`'{}'`),
  top_hashtags:             text('top_hashtags').array().default(sql`'{}'`),
  top_urls:                 text('top_urls').array().default(sql`'{}'`),
  target_entities:          text('target_entities').array().default(sql`'{}'`),
  llm_summary:              text('llm_summary'),

  // Evidence (JSONB)
  contributing_observations: jsonb('contributing_observations').default(sql`'[]'`),
  evidence_chains:           jsonb('evidence_chains').default(sql`'[]'`),

  // Guardian governance (JSONB)
  guardian_votes:            jsonb('guardian_votes').default(sql`'[]'`),
  panel_diversity_score:     numeric('panel_diversity_score', { precision: 5, scale: 4 }),
  weighted_vote_result:      numeric('weighted_vote_result', { precision: 5, scale: 4 }),

  // Supersession
  supersedes_id:            uuid('supersedes_id'),
  superseded_by_id:         uuid('superseded_by_id'),
  merge_source_ids:         text('merge_source_ids').array().default(sql`'{}'`),

  // Model provenance
  detection_model_version:  text('detection_model_version'),
  layer1_score:             numeric('layer1_score', { precision: 5, scale: 4 }),
  layer2_score:             numeric('layer2_score', { precision: 5, scale: 4 }),
  layer3_score:             numeric('layer3_score', { precision: 5, scale: 4 }),

  // Audit
  created_at:               timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  updated_at:               timestamp('updated_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  stateIdx:           index('idx_campaigns_state').on(table.state),
  confidenceIdx:      index('idx_campaigns_confidence').on(table.confidence_score),
  firstSeenIdx:       index('idx_campaigns_first_seen').on(table.first_seen),
  platformsIdx:       index('idx_campaigns_platforms').using('gin', table.platforms),
  coordTypesIdx:      index('idx_campaigns_coordination_types').using('gin', table.coordination_types),
}));
