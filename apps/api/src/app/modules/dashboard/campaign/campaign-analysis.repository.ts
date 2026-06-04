import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { CampaignAnalysis } from '@dissipate/infrastructure/database/entities/campaign-analysis.entity';

/** Fields returned to the client — excludes raw_llm_response. */
const PUBLIC_FIELDS = [
  'analysis_id',
  'campaign_id',
  'account_id',
  'trigger_type',
  'model_used',
  'narrative_summary',
  'threat_actor_profile',
  'tactics_techniques',
  'target_analysis',
  'recommended_actions',
  'confidence_level',
  'created_at',
] as const;

type PublicAnalysis = Omit<CampaignAnalysis, 'raw_llm_response'>;

const CACHE_TTL_MS = 30_000;

@Injectable()
export class CampaignAnalysisRepository extends BaseRepository {
  protected readonly cachePrefix = 'campaign-analysis';

  constructor(
    @InjectRepository(CampaignAnalysis)
    private readonly repo: Repository<CampaignAnalysis>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  /** All analyses for a specific campaign, newest first. */
  async findByCampaignId(campaignId: string): Promise<PublicAnalysis[]> {
    return this.cached<PublicAnalysis[]>(`campaign:${campaignId}`, CACHE_TTL_MS, async () => {
      return this.repo.find({
        where: { campaign_id: campaignId },
        order: { created_at: 'DESC' },
        select: PUBLIC_FIELDS as unknown as (keyof CampaignAnalysis)[],
      }) as Promise<PublicAnalysis[]>;
    });
  }

  /** Single analysis by ID. */
  async findById(analysisId: string): Promise<PublicAnalysis | null> {
    return this.cached<PublicAnalysis | null>(`id:${analysisId}`, CACHE_TTL_MS, async () => {
      return this.repo.findOne({
        where: { analysis_id: analysisId },
        select: PUBLIC_FIELDS as unknown as (keyof CampaignAnalysis)[],
      }) as Promise<PublicAnalysis | null>;
    });
  }

  /**
   * Recent analyses across all campaigns, cursor-based on created_at.
   * @param cursor  ISO timestamp — return results older than this value
   * @param limit   max rows to return (default 20)
   */
  async findRecent(
    cursor: string | undefined,
    limit: number,
  ): Promise<{
    items: PublicAnalysis[];
    next_cursor: string | null;
  }> {
    const fetchLimit = limit + 1; // fetch one extra to detect next page

    const where = cursor ? { created_at: LessThan(new Date(cursor)) } : {};

    const rows = (await this.repo.find({
      where,
      order: { created_at: 'DESC' },
      take: fetchLimit,
      select: PUBLIC_FIELDS as unknown as (keyof CampaignAnalysis)[],
    })) as PublicAnalysis[];

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const next_cursor = hasMore
      ? items[items.length - 1]!.created_at.toISOString()
      : null;

    return { items, next_cursor };
  }
}
