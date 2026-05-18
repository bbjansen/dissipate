import { Injectable, Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { guardianVotes } from '../../../../../../../infrastructure/database/schema/guardian-votes.schema';
import { campaigns } from '../../../../../../../infrastructure/database/schema/campaigns.schema';

type Campaign = typeof campaigns.$inferSelect;

export interface RecordVoteParams {
  campaign_id: string;
  guardianId: string;
  vote: 'confirm' | 'reject';
  rationale: string;
  transition_type: string;
}

@Injectable()
export class GuardianVoteRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async findCampaign(campaignId: string): Promise<Campaign | null> {
    const [row] = await this.db
      .select()
      .from(campaigns)
      .where(eq(campaigns.campaign_id, campaignId))
      .limit(1);
    return row ?? null;
  }

  async recordVote(params: RecordVoteParams): Promise<{ vote_id: string }> {
    const [row] = await this.db
      .insert(guardianVotes)
      .values({
        campaign_id: params.campaign_id,
        guardian_id: params.guardianId,
        vote: params.vote,
        transition_type: params.transition_type,
        reasoning_note: params.rationale,
      })
      .returning({ vote_id: guardianVotes.vote_id });
    return row!;
  }

  async findVotesForCampaign(campaignId: string): Promise<Array<{ vote: 'confirm' | 'reject'; guardianId: string }>> {
    const rows = await this.db
      .select({
        vote: guardianVotes.vote,
        guardianId: guardianVotes.guardian_id,
      })
      .from(guardianVotes)
      .where(eq(guardianVotes.campaign_id, campaignId));

    return rows.map(r => ({
      vote: r.vote as 'confirm' | 'reject',
      guardianId: r.guardianId,
    }));
  }

  async transitionCampaignState(campaignId: string, newState: string, actorId: string): Promise<void> {
    const now = new Date();
    await this.db
      .update(campaigns)
      .set({
        status: newState as any,
        confirmed_by: actorId,
        confirmed_at: now,
        updated_at: now,
      })
      .where(eq(campaigns.campaign_id, campaignId));
  }
}
