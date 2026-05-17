// src/infrastructure/database/schema/guardian-votes.schema.ts
import {
  pgTable, uuid, text, timestamp, boolean, index, uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { campaigns } from './campaigns.schema';

export const guardianVotes = pgTable(
  'guardian_votes',
  {
    voteId: uuid('vote_id').defaultRandom().primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),

    campaignId: uuid('campaign_id').notNull()
      .references(() => campaigns.campaignId),

    // e.g. 'under_review->confirmed'
    transitionType: text('transition_type').notNull(),

    // HMAC-pseudonymized Guardian identifier (64-char hex)
    guardianId: text('guardian_id').notNull(),

    // 'confirm' | 'dispute' | 'retract' | 'abstain'
    vote: text('vote').notNull(),

    reasoningNote: text('reasoning_note'),
    diversityMet: boolean('diversity_met'),
    escalated: boolean('escalated').default(false),
  },
  (table) => [
    index('idx_votes_by_campaign').on(table.campaignId, table.createdAt),
    index('idx_votes_by_guardian').on(table.guardianId, table.createdAt),
    index('idx_votes_transition').on(table.campaignId, table.transitionType),
    // One vote per guardian per campaign per transition type
    uniqueIndex('uq_guardian_vote')
      .on(table.campaignId, table.transitionType, table.guardianId),
  ],
);
