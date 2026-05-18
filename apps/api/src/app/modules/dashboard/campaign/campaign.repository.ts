import { Injectable, Optional } from '@nestjs/common';
import { sql, eq, and, gte, lte, asc, desc } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';
import { PaginatedQuery, PaginatedResponse } from '../../../../../../../libs/common/database/pagination.dto';
import { campaigns } from '../../../../../../../infrastructure/database/schema/campaigns.schema';

type Campaign = typeof campaigns.$inferSelect;

export interface FindCampaignsParams {
  status?: string;
  platform?: string;
  created_after?: string;
  created_before?: string;
  min_confidence?: number;
  sort_by?: string;
  sort_dir?: string;
}

const SORT_COLUMNS: Record<string, any> = {
  confidence: campaigns.coordination_score,
  created_at: campaigns.created_at,
  updated_at: campaigns.updated_at,
} as const;

const CACHE_TTL_MS = 30_000; // 30 seconds

@Injectable()
export class CampaignRepository extends BaseRepository {
  protected readonly cachePrefix = 'campaign';

  constructor(
    db: NodePgDatabase,
    @Optional() cache?: CacheService,
  ) {
    super(db, cache);
  }

  async findCampaigns(
    params: FindCampaignsParams,
    pagination: PaginatedQuery,
  ): Promise<PaginatedResponse<Campaign>> {
    const sortCol = SORT_COLUMNS[params.sort_by ?? 'created_at'] ?? campaigns.created_at;
    const orderFn = params.sort_dir === 'asc' ? asc : desc;

    const conditions: any[] = [];
    if (params.status) conditions.push(eq(campaigns.status, params.status as any));
    if (params.platform) conditions.push(sql`${params.platform} = ANY(${campaigns.platforms})`);
    if (params.created_after) conditions.push(gte(campaigns.created_at, new Date(params.created_after)));
    if (params.created_before) conditions.push(lte(campaigns.created_at, new Date(params.created_before)));
    if (params.min_confidence !== undefined) conditions.push(gte(campaigns.coordination_score, params.min_confidence));

    const where = conditions.length > 0
      ? conditions.length === 1 ? conditions[0] : and(...conditions)
      : undefined;

    const baseQuery = where
      ? this.db.select().from(campaigns).where(where)
      : this.db.select().from(campaigns);

    const rows = await (baseQuery as any)
      .orderBy(orderFn(sortCol))
      .limit(pagination.limit)
      .offset(pagination.skip);

    const [countRow] = where
      ? await this.db.select({ count: sql<number>`count(*)::int` }).from(campaigns).where(where)
      : await this.db.select({ count: sql<number>`count(*)::int` }).from(campaigns);

    return this.buildPaginatedResponse(rows, countRow?.count ?? 0, pagination);
  }

  async findCampaignById(id: string): Promise<Campaign | null> {
    return this.cached<Campaign | null>(`id:${id}`, CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(campaigns)
        .where(eq(campaigns.campaign_id, id))
        .limit(1);
      return row ?? null;
    });
  }

  async transitionCampaignState(
    id: string,
    newState: string,
    _dto: object,
    actorId: string,
  ): Promise<Campaign> {
    const now = new Date();
    const [updated] = await this.db
      .update(campaigns)
      .set({
        status: newState as any,
        confirmed_by: actorId,
        confirmed_at: now,
        updated_at: now,
      })
      .where(eq(campaigns.campaign_id, id))
      .returning();

    await this.invalidate(`id:${id}`);
    return updated!;
  }

  async findCampaignsAwaitingGuardianVote(guardianId: string): Promise<Campaign[]> {
    const result = await this.db.execute(sql`
      SELECT c.*
      FROM campaigns c
      WHERE c.status IN ('detected', 'under_review')
        AND c.campaign_id NOT IN (
          SELECT gv.campaign_id
          FROM guardian_votes gv
          WHERE gv.guardian_id = ${guardianId}
        )
      ORDER BY c.coordination_score DESC, c.created_at ASC
    `);
    return result.rows as unknown as Campaign[];
  }
}
