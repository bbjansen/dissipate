import { Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { GuardianVote } from '@dissipate/infrastructure/database/entities/guardian-vote.entity';
import { Campaign } from '@dissipate/infrastructure/database/entities/campaign.entity';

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

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async findCampaign(campaignId: string): Promise<Campaign | null> {
    return this.cached<Campaign | null>(`campaign:${campaignId}`, CACHE_TTL_MS, async () => {
      return this.ds.getRepository(Campaign).findOne({ where: { campaign_id: campaignId } });
    });
  }

  /**
   * Check if a guardian contributed observations to a campaign.
   * Returns true if the guardian's ID matches any collector_id in campaign_observations
   * for this campaign. Per ADR-017, this enforces conflict-of-interest recusal.
   */
  async hasContributedToCampaign(campaignId: string, guardianId: string): Promise<boolean> {
    const rows: unknown[] = await this.ds.query(
      `SELECT 1
       FROM campaign_observations co
       WHERE co.campaign_id = $1
         AND co.collector_id = $2
       LIMIT 1`,
      [campaignId, guardianId],
    );
    return rows.length > 0;
  }

  async recordVote(params: RecordVoteParams): Promise<{ vote_id: string }> {
    const repo = this.ds.getRepository(GuardianVote);
    const entity = repo.create({
      campaign_id: params.campaign_id,
      guardian_id: params.guardianId,
      vote: params.vote,
      transition_type: params.transition_type,
      reasoning_note: params.rationale,
      bridging_score: params.bridging_score,
      recusal_status: params.recusal_status,
    } as unknown as Partial<GuardianVote>);
    const saved = await repo.save(entity);

    await this.invalidate(`votes:${params.campaign_id}`);
    return { vote_id: (saved as unknown as { vote_id: string }).vote_id };
  }

  async findVotesForCampaign(
    campaignId: string,
  ): Promise<Array<{ vote: 'confirm' | 'reject'; guardianId: string; bridging_score: number }>> {
    return this.cached(`votes:${campaignId}`, CACHE_TTL_MS, async () => {
      const rows = await this.ds.getRepository(GuardianVote).find({
        where: { campaign_id: campaignId },
        select: ['vote', 'guardian_id', 'bridging_score'] as unknown as (keyof GuardianVote)[],
      });

      return rows.map((r) => {
        const rec = r as unknown as {
          vote: string;
          guardian_id: string;
          bridging_score: number | null;
        };
        return {
          vote: rec.vote as 'confirm' | 'reject',
          guardianId: rec.guardian_id,
          bridging_score: rec.bridging_score ?? 1.0,
        };
      });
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
      const rows: Array<{ bridging_score: number }> = await this.ds.query(
        `SELECT bridging_score
         FROM guardian_votes
         WHERE guardian_id = $1
           AND bridging_score IS NOT NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [guardianId],
      );
      return rows[0]?.bridging_score ?? 1.0;
    });
  }

  async transitionCampaignState(
    campaignId: string,
    newState: string,
    actorId: string,
  ): Promise<void> {
    const now = new Date();
    await this.ds.getRepository(Campaign).update(
      { campaign_id: campaignId },
      {
        status: newState,
        confirmed_by: actorId,
        confirmed_at: now,
        updated_at: now,
      } as QueryDeepPartialEntity<Campaign>,
    );

    await this.invalidate(`campaign:${campaignId}`);
  }
}
