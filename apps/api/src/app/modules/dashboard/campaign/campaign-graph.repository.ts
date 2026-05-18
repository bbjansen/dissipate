import { Injectable, Optional } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';

export interface GraphNode {
  id: string;
  pseudonym: string;
  coordination_score: number;
  automation_score: number;
  platform: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  weight: number;
}

export interface CampaignGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

const CACHE_TTL_MS = 60_000; // 60 seconds

@Injectable()
export class CampaignGraphRepository extends BaseRepository {
  protected readonly cachePrefix = 'campaign-graph';

  constructor(
    db: NodePgDatabase,
    @Optional() cache?: CacheService,
  ) {
    super(db, cache);
  }

  async getGraph(campaignId: string): Promise<CampaignGraph> {
    return this.cached<CampaignGraph>(`id:${campaignId}`, CACHE_TTL_MS, async () => {
      const nodesResult = await this.db.execute(sql`
        SELECT DISTINCT
          a.platform_author_id AS id,
          left(encode(sha256(a.platform_author_id::bytea), 'hex'), 16) AS pseudonym,
          coalesce(a.coordination_score, 0)::real AS coordination_score,
          coalesce(a.automation_score, 0)::real AS automation_score,
          a.platform
        FROM campaign_observations co
        JOIN observations o ON o.observation_id = co.observation_id
        JOIN accounts a ON a.platform_author_id = o.platform_author_id
        WHERE co.campaign_id = ${campaignId}::uuid
        LIMIT 200
      `);

      if (nodesResult.rows.length === 0) {
        return { nodes: [], edges: [] };
      }

      const authorIds = nodesResult.rows.map((r: any) => r.id);

      const edgesResult = await this.db.execute(sql`
        SELECT
          e.id::text AS id,
          e.source_platform_author_id AS source,
          e.target_platform_author_id AS target,
          e.edge_type AS type,
          e.weight::real AS weight
        FROM edges e
        WHERE e.source_platform_author_id = ANY(${authorIds})
          AND e.target_platform_author_id = ANY(${authorIds})
        ORDER BY e.weight DESC
        LIMIT 500
      `);

      return {
        nodes: nodesResult.rows as GraphNode[],
        edges: edgesResult.rows as GraphEdge[],
      };
    });
  }
}
