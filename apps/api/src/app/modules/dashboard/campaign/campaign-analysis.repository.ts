import { Injectable } from '@nestjs/common';
import { sql, eq, desc, lt } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { campaignAnalysis } from '../../../../../../../infrastructure/database/schema/campaign-analysis.schema';

type CampaignAnalysisRow = typeof campaignAnalysis.$inferSelect;

/** Fields returned to the client — excludes raw_llm_response. */
const publicColumns = {
  analysis_id: campaignAnalysis.analysis_id,
  campaign_id: campaignAnalysis.campaign_id,
  account_id: campaignAnalysis.account_id,
  trigger_type: campaignAnalysis.trigger_type,
  model_used: campaignAnalysis.model_used,
  narrative_summary: campaignAnalysis.narrative_summary,
  threat_actor_profile: campaignAnalysis.threat_actor_profile,
  tactics_techniques: campaignAnalysis.tactics_techniques,
  target_analysis: campaignAnalysis.target_analysis,
  recommended_actions: campaignAnalysis.recommended_actions,
  confidence_level: campaignAnalysis.confidence_level,
  created_at: campaignAnalysis.created_at,
} as const;

type PublicAnalysis = Omit<CampaignAnalysisRow, 'raw_llm_response'>;

const CACHE_TTL_MS = 30_000;

@Injectable()
export class CampaignAnalysisRepository extends BaseRepository {
  protected readonly cachePrefix = 'campaign-analysis';

  /** All analyses for a specific campaign, newest first. */
  async findByCampaignId(campaignId: string): Promise<PublicAnalysis[]> {
    return this.cached<PublicAnalysis[]>(`campaign:${campaignId}`, CACHE_TTL_MS, async () => {
      const rows = await this.db
        .select(publicColumns)
        .from(campaignAnalysis)
        .where(eq(campaignAnalysis.campaign_id, campaignId))
        .orderBy(desc(campaignAnalysis.created_at));
      return rows;
    });
  }

  /** Single analysis by ID. */
  async findById(analysisId: string): Promise<PublicAnalysis | null> {
    return this.cached<PublicAnalysis | null>(`id:${analysisId}`, CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select(publicColumns)
        .from(campaignAnalysis)
        .where(eq(campaignAnalysis.analysis_id, analysisId))
        .limit(1);
      return row ?? null;
    });
  }

  /**
   * Recent analyses across all campaigns, cursor-based on created_at.
   * @param cursor  ISO timestamp — return results older than this value
   * @param limit   max rows to return (default 20)
   */
  async findRecent(cursor: string | undefined, limit: number): Promise<{
    items: PublicAnalysis[];
    next_cursor: string | null;
  }> {
    const fetchLimit = limit + 1; // fetch one extra to detect next page

    const baseQuery = cursor
      ? this.db
          .select(publicColumns)
          .from(campaignAnalysis)
          .where(lt(campaignAnalysis.created_at, new Date(cursor)))
      : this.db
          .select(publicColumns)
          .from(campaignAnalysis);

    const rows = await (baseQuery as any)
      .orderBy(desc(campaignAnalysis.created_at))
      .limit(fetchLimit);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const next_cursor = hasMore
      ? (items[items.length - 1] as PublicAnalysis).created_at.toISOString()
      : null;

    return { items, next_cursor };
  }
}
