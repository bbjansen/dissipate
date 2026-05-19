import { Injectable } from '@nestjs/common';
import { sql, eq, or, gte, desc, and, inArray } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { accounts } from '../../../../../../infrastructure/database/schema/accounts.schema';
import { observations } from '../../../../../../infrastructure/database/schema/observations.schema';
import { edges } from '../../../../../../infrastructure/database/schema/edges.schema';
import { accountScoreSnapshots } from '../../../../../../infrastructure/database/schema/account-score-snapshots.schema';
import { campaigns } from '../../../../../../infrastructure/database/schema/campaigns.schema';
import { campaignObservations } from '../../../../../../infrastructure/database/schema/campaign-observations.schema';

type Account = typeof accounts.$inferSelect;
type Observation = typeof observations.$inferSelect;
type Edge = typeof edges.$inferSelect;
type ScoreSnapshot = typeof accountScoreSnapshots.$inferSelect;
type Campaign = typeof campaigns.$inferSelect;

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
}

export interface FindAllParams {
  page?: number;
  limit?: number;
  sort?: 'automation_score' | 'coordination_score' | 'observation_count';
  order?: 'asc' | 'desc';
  min_score?: number;
  min_coordination_score?: number;
  platform?: string;
  search?: string;
}

const SORT_COLUMNS = {
  automation_score: accounts.automation_score,
  coordination_score: accounts.coordination_score,
  observation_count: accounts.observation_count,
} as const;

const CACHE_TTL_MS = 30_000; // 30 seconds

@Injectable()
export class AccountsRepository extends BaseRepository {
  protected readonly cachePrefix = 'accounts';

  async findAll(params: FindAllParams): Promise<{ data: Account[]; meta: PaginationMeta }> {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 25, 100);
    const offset = (page - 1) * limit;
    const sortCol = SORT_COLUMNS[params.sort ?? 'automation_score'] ?? accounts.automation_score;

    // Dev search: resolve username → account via entity links or hash prefix
    if (params.search) {
      return this._searchAccounts(params.search, page, limit);
    }

    const conditions: any[] = [];
    if (params.min_score !== undefined) {
      conditions.push(gte(accounts.automation_score, params.min_score));
    }
    if (params.min_coordination_score !== undefined) {
      conditions.push(gte(accounts.coordination_score, params.min_coordination_score));
    }
    if (params.platform !== undefined) {
      conditions.push(eq(accounts.platform, params.platform as any));
    }

    const where = conditions.length > 0
      ? conditions.length === 1 ? conditions[0] : and(...conditions)
      : undefined;

    const baseQuery = where
      ? this.db.select().from(accounts).where(where)
      : this.db.select().from(accounts);

    const data = await (baseQuery as any)
      .orderBy(sql`${sortCol} ${sql.raw(params.order === 'asc' ? 'ASC' : 'DESC')} NULLS LAST`)
      .limit(limit)
      .offset(offset);

    const [countRow] = where
      ? await this.db
          .select({ count: sql<number>`count(*)::int` })
          .from(accounts)
          .where(where)
      : await this.db
          .select({ count: sql<number>`count(*)::int` })
          .from(accounts);

    return { data, meta: { total: countRow?.count ?? 0, page, limit } };
  }

  async _searchAccounts(query: string, page: number, limit: number): Promise<{ data: Account[]; meta: PaginationMeta }> {
    const offset = (page - 1) * limit;
    const isHash = /^[0-9a-f]{8,64}$/i.test(query);

    if (isHash) {
      // Search by hash prefix
      const result = await this.db.execute(sql`
        SELECT * FROM accounts
        WHERE platform_author_id LIKE ${query + '%'}
        ORDER BY observation_count DESC
        LIMIT ${limit} OFFSET ${offset}
      `);
      const countResult = await this.db.execute(sql`
        SELECT COUNT(*)::int AS count FROM accounts
        WHERE platform_author_id LIKE ${query + '%'}
      `);
      const total = (countResult.rows[0] as any)?.count ?? 0;
      return { data: result.rows as Account[], meta: { total, page, limit } };
    }

    // Search by entity name → linked accounts via observations
    const term = `%${query}%`;
    const result = await this.db.execute(sql`
      SELECT DISTINCT a.* FROM accounts a
      JOIN observations o ON o.platform_author_id = a.platform_author_id
      JOIN entity_mentions em ON em.observation_id = o.observation_id
      JOIN entities e ON e.entity_id = em.entity_id
      WHERE e.name ILIKE ${term} OR e.normalized ILIKE ${term}
      ORDER BY a.observation_count DESC
      LIMIT ${limit} OFFSET ${offset}
    `);
    const countResult = await this.db.execute(sql`
      SELECT COUNT(DISTINCT a.platform_author_id)::int AS count FROM accounts a
      JOIN observations o ON o.platform_author_id = a.platform_author_id
      JOIN entity_mentions em ON em.observation_id = o.observation_id
      JOIN entities e ON e.entity_id = em.entity_id
      WHERE e.name ILIKE ${term} OR e.normalized ILIKE ${term}
    `);
    const total = (countResult.rows[0] as any)?.count ?? 0;
    return { data: result.rows as Account[], meta: { total, page, limit } };
  }

  async findById(platformAuthorId: string): Promise<Account | null> {
    return this.cached<Account | null>(`id:${platformAuthorId}`, CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(accounts)
        .where(eq(accounts.platform_author_id, platformAuthorId))
        .limit(1);
      return row ?? null;
    });
  }

  async getObservations(
    platformAuthorId: string,
    params: { page?: number; limit?: number },
  ): Promise<{ data: Observation[]; meta: PaginationMeta }> {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 25, 100);
    const offset = (page - 1) * limit;

    const data = await this.db
      .select()
      .from(observations)
      .where(eq(observations.platform_author_id, platformAuthorId))
      .orderBy(desc(observations.observed_at))
      .limit(limit)
      .offset(offset);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(observations)
      .where(eq(observations.platform_author_id, platformAuthorId));

    return { data, meta: { total: countRow?.count ?? 0, page, limit } };
  }

  async getEdges(platformAuthorId: string): Promise<Edge[]> {
    return this.db
      .select()
      .from(edges)
      .where(
        or(
          eq(edges.source_platform_author_id, platformAuthorId),
          eq(edges.target_platform_author_id, platformAuthorId),
        ),
      )
      .orderBy(desc(edges.weight))
      .limit(100);
  }

  async getScoreHistory(platformAuthorId: string): Promise<ScoreSnapshot[]> {
    return this.cached<ScoreSnapshot[]>(`scores:${platformAuthorId}`, CACHE_TTL_MS, async () => {
      return this.db
        .select()
        .from(accountScoreSnapshots)
        .where(eq(accountScoreSnapshots.platform_author_id, platformAuthorId))
        .orderBy(desc(accountScoreSnapshots.computed_at))
        .limit(200);
    });
  }

  async findCampaignsForAccount(platformAuthorId: string): Promise<Campaign[]> {
    return this.cached<Campaign[]>(`campaigns:${platformAuthorId}`, CACHE_TTL_MS, async () => {
      // Find observation IDs for this account
      const accountObs = await this.db
        .select({ observation_id: observations.observation_id })
        .from(observations)
        .where(eq(observations.platform_author_id, platformAuthorId))
        .limit(500);

      if (accountObs.length === 0) return [];

      const obsIds = accountObs.map((o) => o.observation_id);

      // Find campaign IDs linked via campaign_observations
      const campaignLinks = await this.db
        .selectDistinct({ campaign_id: campaignObservations.campaign_id })
        .from(campaignObservations)
        .where(inArray(campaignObservations.observation_id, obsIds));

      if (campaignLinks.length === 0) return [];

      const campaignIds = campaignLinks.map((c) => c.campaign_id);

      return this.db
        .select()
        .from(campaigns)
        .where(inArray(campaigns.campaign_id, campaignIds))
        .orderBy(desc(campaigns.coordination_score));
    });
  }

  async getEntities(platformAuthorId: string): Promise<Array<{
    entity_id: string;
    entity_type: string;
    name: string;
    mention_count: number;
  }>> {
    return this.cached(`entities:${platformAuthorId}`, CACHE_TTL_MS, async () => {
      const rows = await this.db.execute(sql`
        SELECT e.entity_id, e.entity_type, e.name,
               COUNT(em.observation_id)::int AS mention_count
        FROM entities e
        JOIN entity_mentions em ON em.entity_id = e.entity_id
        JOIN observations o ON o.observation_id = em.observation_id
        WHERE o.platform_author_id = ${platformAuthorId}
        GROUP BY e.entity_id, e.entity_type, e.name
        ORDER BY mention_count DESC
        LIMIT 50
      `);
      return rows.rows as Array<{
        entity_id: string;
        entity_type: string;
        name: string;
        mention_count: number;
      }>;
    });
  }
}
