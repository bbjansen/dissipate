import { Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, MoreThanOrEqual, In } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import {
  PaginatedResponse,
  parseOffsetPagination,
} from '@dissipate/common/database/pagination.dto';
import { Account } from '@dissipate/infrastructure/database/entities/account.entity';
import { Observation } from '@dissipate/infrastructure/database/entities/observation.entity';
import { Edge } from '@dissipate/infrastructure/database/entities/edge.entity';
import { AccountScoreSnapshot } from '@dissipate/infrastructure/database/entities/account-score-snapshot.entity';
import { Campaign } from '@dissipate/infrastructure/database/entities/campaign.entity';
import { CampaignObservation } from '@dissipate/infrastructure/database/entities/campaign-observation.entity';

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
  automation_score: 'automation_score',
  coordination_score: 'coordination_score',
  observation_count: 'observation_count',
} as const;

const CACHE_TTL_MS = 30_000; // 30 seconds

@Injectable()
export class AccountsRepository extends BaseRepository {
  protected readonly cachePrefix = 'accounts';

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() cache?: CacheService
  ) {
    super(cache);
  }

  async findAll(params: FindAllParams): Promise<PaginatedResponse<Account>> {
    const { page, limit, offset } = parseOffsetPagination(params);
    const sortCol =
      SORT_COLUMNS[params.sort ?? 'automation_score'] ?? SORT_COLUMNS.automation_score;
    const orderDir = params.order === 'asc' ? 'ASC' : 'DESC';

    // Dev search: resolve username -> account via entity links or hash prefix
    if (params.search) {
      return this._searchAccounts(params.search, page, limit);
    }

    const repo = this.ds.getRepository(Account);
    const where: FindOptionsWhere<Account> = {};
    if (params.min_score !== undefined) {
      where.automation_score = MoreThanOrEqual(params.min_score);
    }
    if (params.min_coordination_score !== undefined) {
      where.coordination_score = MoreThanOrEqual(params.min_coordination_score);
    }
    if (params.platform !== undefined) {
      where.platform = params.platform as Account['platform'];
    }

    // Use query builder for NULLS LAST ordering
    const qb = repo.createQueryBuilder('a');
    if (params.min_score !== undefined)
      qb.andWhere('a.automation_score >= :ms', { ms: params.min_score });
    if (params.min_coordination_score !== undefined)
      qb.andWhere('a.coordination_score >= :mcs', { mcs: params.min_coordination_score });
    if (params.platform !== undefined) qb.andWhere('a.platform = :p', { p: params.platform });

    const [data, total] = await Promise.all([
      qb
        .clone()
        .addSelect(`a.${sortCol}`)
        .orderBy(`a.${sortCol}`, orderDir, 'NULLS LAST')
        .limit(limit)
        .offset(offset)
        .getMany(),
      qb.clone().getCount(),
    ]);

    return new PaginatedResponse(data, total, page, limit);
  }

  async _searchAccounts(
    query: string,
    page: number,
    limit: number
  ): Promise<PaginatedResponse<Account>> {
    const offset = (page - 1) * limit;
    const isHash = /^[0-9a-f]{8,64}$/i.test(query);

    if (isHash) {
      const rows: Account[] = await this.ds.query(
        `SELECT * FROM accounts
         WHERE platform_author_id LIKE $1
         ORDER BY observation_count DESC
         LIMIT $2 OFFSET $3`,
        [query + '%', limit, offset]
      );
      const countResult: Array<{ count: number }> = await this.ds.query(
        `SELECT COUNT(*)::int AS count FROM accounts
         WHERE platform_author_id LIKE $1`,
        [query + '%']
      );
      const total = countResult[0]?.count ?? 0;
      return new PaginatedResponse(rows, total, page, limit);
    }

    const term = `%${query}%`;
    const rows: Account[] = await this.ds.query(
      `SELECT DISTINCT a.* FROM accounts a
       JOIN observations o ON o.platform_author_id = a.platform_author_id
       JOIN entity_mentions em ON em.observation_id = o.observation_id
       JOIN entities e ON e.entity_id = em.entity_id
       WHERE e.name ILIKE $1 OR e.normalized ILIKE $1
       ORDER BY a.observation_count DESC
       LIMIT $2 OFFSET $3`,
      [term, limit, offset]
    );
    const countResult: Array<{ count: number }> = await this.ds.query(
      `SELECT COUNT(DISTINCT a.platform_author_id)::int AS count FROM accounts a
       JOIN observations o ON o.platform_author_id = a.platform_author_id
       JOIN entity_mentions em ON em.observation_id = o.observation_id
       JOIN entities e ON e.entity_id = em.entity_id
       WHERE e.name ILIKE $1 OR e.normalized ILIKE $1`,
      [term]
    );
    const total = countResult[0]?.count ?? 0;
    return new PaginatedResponse(rows, total, page, limit);
  }

  async findById(platformAuthorId: string): Promise<Account | null> {
    return this.cached<Account | null>(`id:${platformAuthorId}`, CACHE_TTL_MS, async () => {
      return this.ds
        .getRepository(Account)
        .findOne({ where: { platform_author_id: platformAuthorId } });
    });
  }

  async getObservations(
    platformAuthorId: string,
    params: { page?: number; limit?: number }
  ): Promise<PaginatedResponse<Observation>> {
    const { page, limit, offset } = parseOffsetPagination(params);

    const repo = this.ds.getRepository(Observation);
    const [data, total] = await repo.findAndCount({
      where: { platform_author_id: platformAuthorId },
      order: { observed_at: 'DESC' },
      take: limit,
      skip: offset,
    });

    return new PaginatedResponse(data, total, page, limit);
  }

  async getEdges(platformAuthorId: string): Promise<Edge[]> {
    return this.ds
      .getRepository(Edge)
      .createQueryBuilder('e')
      .where('e.source_platform_author_id = :id OR e.target_platform_author_id = :id', {
        id: platformAuthorId,
      })
      .orderBy('e.weight', 'DESC')
      .limit(100)
      .getMany();
  }

  async getScoreHistory(platformAuthorId: string): Promise<AccountScoreSnapshot[]> {
    return this.cached<AccountScoreSnapshot[]>(
      `scores:${platformAuthorId}`,
      CACHE_TTL_MS,
      async () => {
        return this.ds.getRepository(AccountScoreSnapshot).find({
          where: { platform_author_id: platformAuthorId },
          order: { computed_at: 'DESC' },
          take: 200,
        });
      }
    );
  }

  async findCampaignsForAccount(platformAuthorId: string): Promise<Campaign[]> {
    return this.cached<Campaign[]>(`campaigns:${platformAuthorId}`, CACHE_TTL_MS, async () => {
      const obsRepo = this.ds.getRepository(Observation);
      const accountObs = await obsRepo.find({
        where: { platform_author_id: platformAuthorId },
        select: ['observation_id'],
        take: 500,
      });

      if (accountObs.length === 0) return [];

      const obsIds = accountObs.map((o) => o.observation_id);

      const linkRows = await this.ds
        .getRepository(CampaignObservation)
        .createQueryBuilder('co')
        .select('DISTINCT co.campaign_id', 'campaign_id')
        .where('co.observation_id IN (:...ids)', { ids: obsIds })
        .getRawMany<{ campaign_id: string }>();

      if (linkRows.length === 0) return [];

      const campaignIds = linkRows.map((c) => c.campaign_id);

      return this.ds.getRepository(Campaign).find({
        where: { campaign_id: In(campaignIds) },
        order: { coordination_score: 'DESC' },
      });
    });
  }

  async getEntities(platformAuthorId: string): Promise<
    Array<{
      entity_id: string;
      entity_type: string;
      name: string;
      mention_count: number;
    }>
  > {
    return this.cached(`entities:${platformAuthorId}`, CACHE_TTL_MS, async () => {
      const rows: Array<{
        entity_id: string;
        entity_type: string;
        name: string;
        mention_count: number;
      }> = await this.ds.query(
        `SELECT e.entity_id, e.entity_type, e.name,
                COUNT(em.observation_id)::int AS mention_count
         FROM entities e
         JOIN entity_mentions em ON em.entity_id = e.entity_id
         JOIN observations o ON o.observation_id = em.observation_id
         WHERE o.platform_author_id = $1
         GROUP BY e.entity_id, e.entity_type, e.name
         ORDER BY mention_count DESC
         LIMIT 50`,
        [platformAuthorId]
      );
      return rows;
    });
  }
}
