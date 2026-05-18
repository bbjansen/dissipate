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
}

export interface GraphResult {
  nodes: Account[];
  edges: Edge[];
}

const CACHE_TTL_MS = 20_000; // 20 seconds

@Injectable()
export class NetworkRepository extends BaseRepository {
  protected readonly cachePrefix = 'network';

  async getGraph(params: GraphParams): Promise<GraphResult> {
    const minWeight = params.min_weight ?? 0.5;
    const hours = params.hours ?? 24;
    const limit = Math.min(params.limit ?? 500, 2000);

    return this.cached<GraphResult>(
      `graph:w${minWeight}:h${hours}:l${limit}`,
      CACHE_TTL_MS,
      async () => {
        const conditions = [
          gte(edges.weight, String(minWeight)),
          gte(edges.window_start, sql`now() - ${`${hours} hours`}::interval`),
        ];

        const edgeRows = await this.db
          .select()
          .from(edges)
          .where(and(...conditions))
          .limit(limit);

        if (edgeRows.length === 0) {
          return { nodes: [], edges: [] };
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

        return { nodes: nodeRows, edges: edgeRows };
      },
    );
  }
}
