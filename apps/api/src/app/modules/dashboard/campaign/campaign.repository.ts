/**
 * EXEMPT from the 200-LOC service rule per
 * docs/audits/2026-06-04-monorepo-refactor-gap-audit.md §2.2 (R3 row).
 * This class is a pure data-access mapper with one SQL per public method;
 * the 200-LOC rule targets god services with business logic, not query
 * mappers. The `max-lines` eslint rule already raises its budget to 500
 * for `*.repository.ts` files, so no disable is needed for that — the
 * `max-params` disable is kept narrow for the few signature-wide methods
 * the repository surface intentionally exposes.
 */
/* eslint-disable max-params -- repository signature breadth is intentional (see header JSDoc + audit §2.2 R3 exemption). */
import { Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { PaginatedQuery, PaginatedResponse } from '@dissipate/common/database/pagination.dto';
import { Campaign } from '@dissipate/persistence/database/entities/campaign.entity';

export interface FindCampaignsParams {
  status?: string | undefined;
  platform?: string | undefined;
  created_after?: string | undefined;
  created_before?: string | undefined;
  min_confidence?: number | undefined;
  sort_by?: string | undefined;
  sort_dir?: string | undefined;
}

const SORT_COLUMNS: Record<string, string> = {
  confidence: 'coordination_score',
  created_at: 'created_at',
  updated_at: 'updated_at',
};

const CACHE_TTL_MS = 30_000; // 30 seconds

@Injectable()
export class CampaignRepository extends BaseRepository {
  protected readonly cachePrefix = 'campaign';

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() cache?: CacheService
  ) {
    super(cache);
  }

  async findCampaigns(
    params: FindCampaignsParams,
    pagination: PaginatedQuery
  ): Promise<PaginatedResponse<Campaign>> {
    const sortCol = SORT_COLUMNS[params.sort_by ?? 'created_at'] ?? 'created_at';
    const orderDir = params.sort_dir === 'asc' ? 'ASC' : 'DESC';

    const repo = this.ds.getRepository(Campaign);
    const qb = repo.createQueryBuilder('c');

    if (params.status) qb.andWhere('c.status = :status', { status: params.status });
    if (params.platform) qb.andWhere(':platform = ANY(c.platforms)', { platform: params.platform });
    if (params.created_after)
      qb.andWhere('c.created_at >= :after', { after: new Date(params.created_after) });
    if (params.created_before)
      qb.andWhere('c.created_at <= :before', { before: new Date(params.created_before) });
    if (params.min_confidence !== undefined) {
      qb.andWhere('c.coordination_score >= :mc', { mc: params.min_confidence });
    }

    const [rows, total] = await Promise.all([
      qb
        .clone()
        .orderBy(`c.${sortCol}`, orderDir)
        .limit(pagination.limit)
        .offset(pagination.skip)
        .getMany(),
      qb.clone().getCount(),
    ]);

    return this.buildPaginatedResponse(rows, total, pagination);
  }

  async findCampaignById(id: string): Promise<Campaign | null> {
    return this.cached<Campaign | null>(`id:${id}`, CACHE_TTL_MS, async () => {
      return this.ds.getRepository(Campaign).findOne({ where: { campaign_id: id } });
    });
  }

  async transitionCampaignState(
    id: string,
    newState: string,
    _dto: object,
    actorId: string
  ): Promise<Campaign> {
    const now = new Date();
    const repo = this.ds.getRepository(Campaign);
    await repo.update({ campaign_id: id }, {
      status: newState,
      confirmed_by: actorId,
      confirmed_at: now,
      updated_at: now,
    } as QueryDeepPartialEntity<Campaign>);

    await this.invalidate(`id:${id}`);

    const updated = await repo.findOne({ where: { campaign_id: id } });
    return updated as Campaign;
  }

  async findCampaignsAwaitingGuardianVote(guardianId: string): Promise<Campaign[]> {
    return this.ds.query(
      `SELECT c.*
       FROM campaigns c
       WHERE c.status IN ('detected', 'under_review')
         AND c.campaign_id NOT IN (
           SELECT gv.campaign_id
           FROM guardian_votes gv
           WHERE gv.guardian_id = $1
         )
       ORDER BY c.coordination_score DESC, c.created_at ASC`,
      [guardianId]
    );
  }

  async findObservationsForCampaign(campaignId: string, limit = 50) {
    return this.ds.query(
      `SELECT o.observation_id, o.platform, o.platform_author_id, o.text_excerpt,
              o.observed_at, o.hashtags, o.urls, o.text_hash
       FROM campaign_observations co
       JOIN observations o ON co.observation_id = o.observation_id
       WHERE co.campaign_id = $1
       ORDER BY o.observed_at DESC
       LIMIT $2`,
      [campaignId, limit]
    );
  }

  /**
   * Populate primary_hashtags and primary_urls on a campaign by aggregating
   * from its linked observations via campaign_observations.
   */
  async enrichCampaignMetadata(campaignId: string): Promise<void> {
    // Aggregate hashtags
    const hashtagRows: Array<{ tags: string[] | null }> = await this.ds.query(
      `SELECT array_agg(DISTINCT tag ORDER BY tag) AS tags
       FROM campaign_observations co
       JOIN observations o ON co.observation_id = o.observation_id
       CROSS JOIN LATERAL unnest(o.hashtags) AS tag
       WHERE co.campaign_id = $1
         AND o.hashtags IS NOT NULL
         AND array_length(o.hashtags, 1) > 0`,
      [campaignId]
    );
    const hashtags = hashtagRows[0]?.tags ?? null;

    // Aggregate URLs
    const urlRows: Array<{ urls: string[] | null }> = await this.ds.query(
      `SELECT array_agg(DISTINCT u ORDER BY u) AS urls
       FROM campaign_observations co
       JOIN observations o ON co.observation_id = o.observation_id
       CROSS JOIN LATERAL unnest(o.urls) AS u
       WHERE co.campaign_id = $1
         AND o.urls IS NOT NULL
         AND array_length(o.urls, 1) > 0`,
      [campaignId]
    );
    const urls = urlRows[0]?.urls ?? null;

    const updates: Record<string, unknown> = { updated_at: new Date() };
    if (hashtags) updates['primary_hashtags'] = hashtags;
    if (urls) updates['primary_urls'] = urls;

    await this.ds
      .getRepository(Campaign)
      .update({ campaign_id: campaignId }, updates as QueryDeepPartialEntity<Campaign>);

    await this.invalidate(`id:${campaignId}`);
  }

  /**
   * Bulk-enrich all campaigns that have linked observations but are missing
   * primary_hashtags. Intended as a one-time seed operation.
   */
  async seedAllCampaignMetadata(): Promise<number> {
    // Populate primary_hashtags
    await this.ds.query(`
      UPDATE campaigns c SET primary_hashtags = sub.tags
      FROM (
        SELECT co.campaign_id, array_agg(DISTINCT tag ORDER BY tag) AS tags
        FROM campaign_observations co
        JOIN observations o ON co.observation_id = o.observation_id
        CROSS JOIN LATERAL unnest(o.hashtags) AS tag
        WHERE o.hashtags IS NOT NULL AND array_length(o.hashtags, 1) > 0
        GROUP BY co.campaign_id
      ) sub
      WHERE c.campaign_id = sub.campaign_id
    `);

    // Populate primary_urls
    await this.ds.query(`
      UPDATE campaigns c SET primary_urls = sub.urls
      FROM (
        SELECT co.campaign_id, array_agg(DISTINCT u ORDER BY u) AS urls
        FROM campaign_observations co
        JOIN observations o ON co.observation_id = o.observation_id
        CROSS JOIN LATERAL unnest(o.urls) AS u
        WHERE o.urls IS NOT NULL AND array_length(o.urls, 1) > 0
        GROUP BY co.campaign_id
      ) sub
      WHERE c.campaign_id = sub.campaign_id
    `);

    // Return count of campaigns that now have hashtags
    const countResult: Array<{ cnt: number }> = await this.ds.query(
      `SELECT count(*)::int AS cnt FROM campaigns
       WHERE primary_hashtags IS NOT NULL AND array_length(primary_hashtags, 1) > 0`
    );
    return countResult[0]?.cnt ?? 0;
  }

  async findRelatedCampaigns(
    campaignId: string,
    limit = 10
  ): Promise<(Campaign & { similarity_score: number })[]> {
    return this.ds.query(
      `SELECT c2.*, best.similarity_score
       FROM (
         SELECT c2.campaign_id,
                max(similarity(n1, n2)) AS similarity_score
         FROM campaigns c1
         CROSS JOIN LATERAL unnest(c1.primary_narratives) AS n1
         JOIN campaigns c2 ON c2.campaign_id != c1.campaign_id
         CROSS JOIN LATERAL unnest(c2.primary_narratives) AS n2
         WHERE c1.campaign_id = $1
           AND c2.status NOT IN ('retracted', 'archived')
           AND similarity(n1, n2) > 0.5
         GROUP BY c2.campaign_id
       ) best
       JOIN campaigns c2 ON c2.campaign_id = best.campaign_id
       ORDER BY best.similarity_score DESC
       LIMIT $2`,
      [campaignId, limit]
    );
  }
}
