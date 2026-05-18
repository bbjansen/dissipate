import {
  pgTable, uuid, timestamp, text, real, index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const guardianVotes = pgTable('guardian_votes', {
  vote_id:                    uuid('vote_id').defaultRandom().primaryKey(),
  campaign_id:                uuid('campaign_id').notNull(),
  guardian_pseudonym:          text('guardian_pseudonym').notNull(),
  decision:                   text('decision').notNull(),
  confidence_annotation:       real('confidence_annotation'),
  bridging_score_at_review:    real('bridging_score_at_review'),
  recusal_status:              text('recusal_status').notNull().default('active'),
  voted_at:                   timestamp('voted_at', { withTimezone: true }).notNull().default(sql`now()`),
}, (table) => ({
  campaignIdx:    index('idx_guardian_votes_campaign').on(table.campaign_id),
  guardianIdx:    index('idx_guardian_votes_guardian').on(table.guardian_pseudonym),
}));
