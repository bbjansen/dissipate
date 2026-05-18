import { Injectable, Optional } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';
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

const CACHE_TTL_MS = 30_000; // 30 seconds

@Injectable()
export class GuardianVoteRepository extends BaseRepository {
  protected readonly cachePrefix = 'guardian-vote';

  constructor(
    db: NodePgDatabase,
    @Optional() cache?: CacheService,
  ) {
    super(db, cache);
  }

  async findCampaign(campaignId: string): Promise<Campaign | null> {
    return this.cached<Campaign | null>(`campaign:${campaignId}`, CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(campaigns)
        .where(eq(campaigns.campaign_id, campaignId))
        .limit(1);
      return row ?? null;
    });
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

    await this.invalidate(`votes:${params.campaign_id}`);
    return row!;
  }

  async findVotesForCampaign(campaignId: string): Promise<Array<{ vote: 'confirm' | 'reject'; guardianId: string }>> {
    return this.cached(`votes:${campaignId}`, CACHE_TTL_MS, async () => {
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
    });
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

    await this.invalidate(`campaign:${campaignId}`);
  }
}
