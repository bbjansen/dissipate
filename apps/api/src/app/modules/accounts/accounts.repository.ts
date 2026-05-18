import { Injectable, Optional } from '@nestjs/common';
import { sql, eq, or, gte, desc, and } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../libs/common/cache/cache.service';
import { accounts } from '../../../../../../infrastructure/database/schema/accounts.schema';
import { observations } from '../../../../../../infrastructure/database/schema/observations.schema';
import { edges } from '../../../../../../infrastructure/database/schema/edges.schema';
import { accountScoreSnapshots } from '../../../../../../infrastructure/database/schema/account-score-snapshots.schema';

type Account = typeof accounts.$inferSelect;
type Observation = typeof observations.$inferSelect;
type Edge = typeof edges.$inferSelect;
type ScoreSnapshot = typeof accountScoreSnapshots.$inferSelect;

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

  constructor(
    db: NodePgDatabase,
    @Optional() cache?: CacheService,
  ) {
    super(db, cache);
  }

  async findAll(params: FindAllParams): Promise<{ data: Account[]; meta: PaginationMeta }> {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 25, 100);
    const offset = (page - 1) * limit;
    const sortCol = SORT_COLUMNS[params.sort ?? 'automation_score'] ?? accounts.automation_score;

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
}
