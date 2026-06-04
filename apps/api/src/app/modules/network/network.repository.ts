import { Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { Edge } from '@dissipate/infrastructure/database/entities/edge.entity';
import { Account } from '@dissipate/infrastructure/database/entities/account.entity';

export interface GraphParams {
  min_weight?: number;
  hours?: number;
  limit?: number;
  from_date?: string;
  to_date?: string;
}

export interface GraphPaginationMeta {
  edgeCount: number;
  nodeCount: number;
  limit: number;
  hasMore: boolean;
}

export interface GraphResult {
  nodes: Account[];
  edges: Edge[];
  meta: GraphPaginationMeta;
}

const CACHE_TTL_MS = 20_000; // 20 seconds

@Injectable()
export class NetworkRepository extends BaseRepository {
  protected readonly cachePrefix = 'network';

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async getGraph(params: GraphParams): Promise<GraphResult> {
    const minWeight = params.min_weight ?? 0.5;
    const hours = params.hours ?? 24;
    const limit = Math.min(params.limit ?? 500, 2000);
    const fromDate = params.from_date ?? null;
    const toDate = params.to_date ?? null;

    const cacheKey = fromDate && toDate
      ? `graph:w${minWeight}:f${fromDate}:t${toDate}:l${limit}`
      : `graph:w${minWeight}:h${hours}:l${limit}`;

    return this.cached<GraphResult>(
      cacheKey,
      CACHE_TTL_MS,
      async () => {
        const edgeRepo = this.ds.getRepository(Edge);
        const accountRepo = this.ds.getRepository(Account);

        const qb = edgeRepo
          .createQueryBuilder('e')
          .where('e.weight >= :minWeight', { minWeight: String(minWeight) });

        if (fromDate && toDate) {
          qb.andWhere('e.window_start >= :fromDate::timestamptz', { fromDate })
            .andWhere('e.window_end <= :toDate::timestamptz', { toDate });
        } else {
          qb.andWhere(`e.window_start >= now() - (:hours || ' hours')::interval`, { hours });
        }

        const edgeRows = await qb.limit(limit).getMany();

        if (edgeRows.length === 0) {
          return {
            nodes: [],
            edges: [],
            meta: { edgeCount: 0, nodeCount: 0, limit, hasMore: false },
          };
        }

        const authorIds = new Set<string>();
        for (const edge of edgeRows) {
          authorIds.add(edge.source_platform_author_id);
          authorIds.add(edge.target_platform_author_id);
        }

        const nodeRows = await accountRepo.find({
          where: { platform_author_id: In([...authorIds]) },
        });

        return {
          nodes: nodeRows,
          edges: edgeRows,
          meta: {
            edgeCount: edgeRows.length,
            nodeCount: nodeRows.length,
            limit,
            hasMore: edgeRows.length === limit,
          },
        };
      },
    );
  }
}
