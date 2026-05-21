import { pgTable, uuid, text, timestamp, boolean, real, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const guardianVotes = pgTable('guardian_votes', {
  vote_id:          uuid('vote_id').defaultRandom().primaryKey(),
  created_at:       timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  campaign_id:      uuid('campaign_id').notNull(),
  transition_type:  text('transition_type').notNull(),
  guardian_id:      text('guardian_id').notNull(),
  vote:             text('vote').notNull(),
  reasoning_note:   text('reasoning_note'),
  bridging_score:   real('bridging_score'),
  recusal_status:   text('recusal_status').notNull().default('active'),
  diversity_met:    boolean('diversity_met'),
  escalated:        boolean('escalated').default(false),
}, (table) => ({
  campaignIdx:    index('idx_votes_by_campaign').on(table.campaign_id, table.created_at),
  guardianIdx:    index('idx_votes_by_guardian').on(table.guardian_id, table.created_at),
  transitionIdx:  index('idx_votes_transition').on(table.campaign_id, table.transition_type),
  uniqueVote:     uniqueIndex('uq_guardian_vote').on(table.campaign_id, table.transition_type, table.guardian_id),
}));
