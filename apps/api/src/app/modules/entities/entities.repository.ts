import { Injectable } from '@nestjs/common';
import { sql, eq, and } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { PaginatedResponse, parseOffsetPagination } from '../../../../../../libs/common/database/pagination.dto';
import { entities } from '../../../../../../infrastructure/database/schema/entities.schema';
import { entityMentions } from '../../../../../../infrastructure/database/schema/entities.schema';

type Entity = typeof entities.$inferSelect;

export interface FindAllParams {
  page?: number;
  limit?: number;
  sort?: 'mention_count' | 'first_seen_at' | 'last_seen_at' | 'name';
  order?: 'asc' | 'desc';
  type?: string;
}

export interface CoOccurrence {
  entity_id: string;
  entity_type: string;
  name: string;
  normalized: string | null;
  mention_count: number;
  co_occurrence_count: number;
  [key: string]: unknown;
}

export interface MentioningAccount {
  platform_author_id: string;
  platform: string;
  mention_count: number;
  [key: string]: unknown;
}

export interface GraphNode {
  entity_id: string;
  entity_type: string;
  name: string;
  mention_count: number;
  [key: string]: unknown;
}

export interface GraphEdge {
  source: string;
  target: string;
  weight: number;
  [key: string]: unknown;
}

export interface EntityGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

const SORT_COLUMNS = {
  mention_count: entities.mention_count,
  first_seen_at: entities.first_seen_at,
  last_seen_at: entities.last_seen_at,
  name: entities.name,
} as const;

const CACHE_TTL_MS = 30_000;

@Injectable()
export class EntitiesRepository extends BaseRepository {
  protected readonly cachePrefix = 'entities';

  async findAll(params: FindAllParams): Promise<PaginatedResponse<Entity>> {
    const { page, limit, offset } = parseOffsetPagination(params);
    const sortCol = SORT_COLUMNS[params.sort ?? 'mention_count'] ?? entities.mention_count;

    const conditions: any[] = [];
    if (params.type !== undefined) {
      conditions.push(eq(entities.entity_type, params.type));
    }

    const where = conditions.length > 0
      ? conditions.length === 1 ? conditions[0] : and(...conditions)
      : undefined;

    const baseQuery = where
      ? this.db.select().from(entities).where(where)
      : this.db.select().from(entities);

    const data = await (baseQuery as any)
      .orderBy(sql`${sortCol} ${sql.raw(params.order === 'asc' ? 'ASC' : 'DESC')} NULLS LAST`)
      .limit(limit)
      .offset(offset);

    const [countRow] = where
      ? await this.db
          .select({ count: sql<number>`count(*)::int` })
          .from(entities)
          .where(where)
      : await this.db
          .select({ count: sql<number>`count(*)::int` })
          .from(entities);

    return new PaginatedResponse(data, countRow?.count ?? 0, page, limit);
  }

  async findById(entityId: string): Promise<Entity | null> {
    return this.cached<Entity | null>(`id:${entityId}`, CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(entities)
        .where(eq(entities.entity_id, entityId))
        .limit(1);
      return row ?? null;
    });
  }

  async findCoOccurrences(entityId: string, limit = 20): Promise<CoOccurrence[]> {
    const safeLimit = Math.min(limit, 100);

    const rows = await this.db.execute<CoOccurrence>(sql`
      SELECT
        e.entity_id,
        e.entity_type,
        e.name,
        e.normalized,
        e.mention_count,
        count(*)::int AS co_occurrence_count
      FROM entity_mentions em1
      JOIN entity_mentions em2 ON em1.observation_id = em2.observation_id
        AND em1.entity_id != em2.entity_id
      JOIN entities e ON e.entity_id = em2.entity_id
      WHERE em1.entity_id = ${entityId}
      GROUP BY e.entity_id, e.entity_type, e.name, e.normalized, e.mention_count
      ORDER BY co_occurrence_count DESC
      LIMIT ${safeLimit}
    `);

    return rows.rows;
  }

  async findMentioningAccounts(entityId: string, limit = 20): Promise<MentioningAccount[]> {
    const safeLimit = Math.min(limit, 100);

    const rows = await this.db.execute<MentioningAccount>(sql`
      SELECT
        o.platform_author_id,
        o.platform::text AS platform,
        count(*)::int AS mention_count
      FROM entity_mentions em
      JOIN observations o ON o.observation_id = em.observation_id
      WHERE em.entity_id = ${entityId}
      GROUP BY o.platform_author_id, o.platform
      ORDER BY mention_count DESC
      LIMIT ${safeLimit}
    `);

    return rows.rows;
  }

  async findObservations(entityId: string, limit = 500): Promise<any[]> {
    const safeLimit = Math.min(limit, 1000);

    return this.cached<any[]>(`obs:${entityId}`, CACHE_TTL_MS, async () => {
      const rows = await this.db.execute(sql`
        SELECT
          o.observation_id,
          o.observed_at,
          o.cc_sentiment AS sentiment
        FROM entity_mentions em
        JOIN observations o ON o.observation_id = em.observation_id
        WHERE em.entity_id = ${entityId}
          AND o.observed_at IS NOT NULL
        ORDER BY o.observed_at DESC
        LIMIT ${safeLimit}
      `);
      return rows.rows;
    });
  }

  async getGraph(minMentions = 2, limit = 200, entityType?: string): Promise<EntityGraph> {
    const safeLimit = Math.min(limit, 500);

    const typeFilter = entityType ? sql` AND entity_type = ${entityType}` : sql``;

    const nodeRows = await this.db.execute<GraphNode>(sql`
      SELECT
        entity_id,
        entity_type,
        name,
        mention_count
      FROM entities
      WHERE mention_count >= ${minMentions} ${typeFilter}
      ORDER BY mention_count DESC
      LIMIT ${safeLimit}
    `);

    const edgeRows = await this.db.execute<GraphEdge>(sql`
      SELECT
        em1.entity_id AS source,
        em2.entity_id AS target,
        count(*)::int AS weight
      FROM entity_mentions em1
      JOIN entity_mentions em2 ON em1.observation_id = em2.observation_id
        AND em1.entity_id < em2.entity_id
      WHERE em1.entity_id IN (
        SELECT entity_id FROM entities WHERE mention_count >= ${minMentions} ${typeFilter}
      )
      AND em2.entity_id IN (
        SELECT entity_id FROM entities WHERE mention_count >= ${minMentions} ${typeFilter}
      )
      GROUP BY em1.entity_id, em2.entity_id
      ORDER BY weight DESC
      LIMIT ${safeLimit}
    `);

    return {
      nodes: nodeRows.rows,
      edges: edgeRows.rows,
    };
  }
}
