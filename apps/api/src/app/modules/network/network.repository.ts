import { Injectable, Inject } from '@nestjs/common';
import { sql, gte, and, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import Redis from 'ioredis';
import { DRIZZLE_CONNECTION, REDIS_CONNECTION } from '../../../../../../infrastructure/database/tokens';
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

const CACHE_TTL_S = 30;

@Injectable()
export class NetworkRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
    @Inject(REDIS_CONNECTION) private readonly redis: Redis,
  ) {}

  async getGraph(params: GraphParams): Promise<GraphResult> {
    const minWeight = params.min_weight ?? 0.5;
    const hours = params.hours ?? 24;
    const limit = Math.min(params.limit ?? 500, 2000);

    const cacheKey = `network:graph:${hours}:${minWeight}:${limit}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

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

    const result: GraphResult = { nodes: nodeRows, edges: edgeRows };
    await this.redis.set(cacheKey, JSON.stringify(result), 'EX', CACHE_TTL_S);
    return result;
  }
}
