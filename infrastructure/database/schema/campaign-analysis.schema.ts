import { pgTable, uuid, text, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const campaignAnalysis = pgTable('campaign_analysis', {
  analysis_id:          uuid('analysis_id').defaultRandom().primaryKey(),
  campaign_id:          uuid('campaign_id'),
  account_id:           text('account_id'),
  trigger_type:         text('trigger_type').notNull(),
  model_used:           text('model_used').notNull(),
  narrative_summary:    text('narrative_summary'),
  threat_actor_profile: jsonb('threat_actor_profile').default(sql`'{}'`),
  tactics_techniques:   text('tactics_techniques').array().default(sql`'{}'`),
  target_analysis:      jsonb('target_analysis').default(sql`'{}'`),
  recommended_actions:  text('recommended_actions').array().default(sql`'{}'`),
  confidence_level:     text('confidence_level').default('low'),
  raw_llm_response:     jsonb('raw_llm_response').default(sql`'{}'`),
  created_at:           timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  campaignIdx:  index('idx_campaign_analysis_campaign').on(table.campaign_id),
  createdIdx:   index('idx_campaign_analysis_created').on(table.created_at),
}));
