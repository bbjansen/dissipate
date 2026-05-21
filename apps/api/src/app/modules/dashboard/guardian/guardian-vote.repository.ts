import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { guardianVotes } from '../../../../../../../infrastructure/database/schema/guardian-votes.schema';
import { campaigns } from '../../../../../../../infrastructure/database/schema/campaigns.schema';

type Campaign = typeof campaigns.$inferSelect;

export interface RecordVoteParams {
  campaign_id: string;
  guardianId: string;
  vote: 'confirm' | 'reject';
  rationale: string;
  transition_type: string;
  bridging_score: number;
  recusal_status: 'active' | 'recused';
}

const CACHE_TTL_MS = 30_000; // 30 seconds

@Injectable()
export class GuardianVoteRepository extends BaseRepository {
  protected readonly cachePrefix = 'guardian-vote';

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

  /**
   * Check if a guardian contributed observations to a campaign.
   * Returns true if the guardian's ID matches any collector_id in campaign_observations
   * for this campaign. Per ADR-017, this enforces conflict-of-interest recusal.
   */
  async hasContributedToCampaign(campaignId: string, guardianId: string): Promise<boolean> {
    const result = await this.db.execute(sql`
      SELECT 1
      FROM campaign_observations co
      WHERE co.campaign_id = ${campaignId}
        AND co.collector_id = ${guardianId}
      LIMIT 1
    `);
    return result.rows.length > 0;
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
        bridging_score: params.bridging_score,
        recusal_status: params.recusal_status,
      })
      .returning({ vote_id: guardianVotes.vote_id });

    await this.invalidate(`votes:${params.campaign_id}`);
    return row!;
  }

  async findVotesForCampaign(campaignId: string): Promise<Array<{ vote: 'confirm' | 'reject'; guardianId: string; bridging_score: number }>> {
    return this.cached(`votes:${campaignId}`, CACHE_TTL_MS, async () => {
      const rows = await this.db
        .select({
          vote: guardianVotes.vote,
          guardianId: guardianVotes.guardian_id,
          bridging_score: guardianVotes.bridging_score,
        })
        .from(guardianVotes)
        .where(eq(guardianVotes.campaign_id, campaignId));

      return rows.map(r => ({
        vote: r.vote as 'confirm' | 'reject',
        guardianId: r.guardianId,
        bridging_score: r.bridging_score ?? 1.0,
      }));
    });
  }

  /**
   * Retrieve a guardian's bridging score. This is the cross-partisan diversity
   * metric defined in ADR-008 / ADR-017. Currently looks up the most recent
   * recorded bridging_score from prior votes. If no prior votes exist, returns
   * the default score of 1.0 (equal weighting).
   *
   * When a dedicated guardian_profiles table is added with a computed
   * bridging_score column (updated by the trust score pipeline), this method
   * should query that table instead. The bridging score should reflect review
   * history diversity across platform communities, geographic regions, and
   * narrative clusters.
   */
  async findGuardianBridgingScore(guardianId: string): Promise<number> {
    return this.cached(`bridging:${guardianId}`, CACHE_TTL_MS, async () => {
      const result = await this.db.execute(sql`
        SELECT bridging_score
        FROM guardian_votes
        WHERE guardian_id = ${guardianId}
          AND bridging_score IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 1
      `);
      const row = result.rows[0] as { bridging_score: number } | undefined;
      return row?.bridging_score ?? 1.0;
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
