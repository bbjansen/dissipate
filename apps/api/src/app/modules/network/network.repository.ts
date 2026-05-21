import { Injectable } from '@nestjs/common';
import { sql, gte, and, inArray } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { edges } from '../../../../../../infrastructure/database/schema/edges.schema';
import { accounts } from '../../../../../../infrastructure/database/schema/accounts.schema';

type Account = typeof accounts.$inferSelect;
type Edge = typeof edges.$inferSelect;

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
        const conditions = [
          gte(edges.weight, String(minWeight)),
        ];

        if (fromDate && toDate) {
          conditions.push(gte(edges.window_start, sql`${fromDate}::timestamptz`));
          conditions.push(sql`${edges.window_end} <= ${toDate}::timestamptz`);
        } else {
          conditions.push(gte(edges.window_start, sql`now() - ${`${hours} hours`}::interval`));
        }

        const edgeRows = await this.db
          .select()
          .from(edges)
          .where(and(...conditions))
          .limit(limit);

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

        const nodeRows = await this.db
          .select()
          .from(accounts)
          .where(inArray(accounts.platform_author_id, [...authorIds]));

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
