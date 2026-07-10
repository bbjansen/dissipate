import { Injectable, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import {
  PaginatedResponse,
  parseOffsetPagination,
} from '@dissipate/common/database/pagination.dto';
import { EntityRecord as EntityRow } from '@dissipate/persistence/database/entities/entity.entity';

export interface FindAllParams {
  page?: number;
  limit?: number;
  sort?: 'mention_count' | 'unique_accounts' | 'first_seen_at' | 'last_seen_at' | 'name';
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
  unique_accounts: number;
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
  mention_count: 'mention_count',
  // Account spread — a spam-resistant salience sort (one account repeating an
  // entity inflates mention_count but not unique_accounts).
  unique_accounts: 'unique_accounts',
  first_seen_at: 'first_seen_at',
  last_seen_at: 'last_seen_at',
  name: 'name',
} as const;

const CACHE_TTL_MS = 30_000;

@Injectable()
export class EntitiesRepository extends BaseRepository {
  protected readonly cachePrefix = 'entities';

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Optional() cache?: CacheService
  ) {
    super(cache);
  }

  async findAll(params: FindAllParams): Promise<PaginatedResponse<EntityRow>> {
    const { page, limit, offset } = parseOffsetPagination(params);
    const sortCol = SORT_COLUMNS[params.sort ?? 'mention_count'] ?? SORT_COLUMNS.mention_count;
    const orderDir = params.order === 'asc' ? 'ASC' : 'DESC';

    const repo = this.ds.getRepository(EntityRow);
    const qb = repo.createQueryBuilder('e');
    if (params.type !== undefined) {
      qb.andWhere('e.entity_type = :type', { type: params.type });
    }

    const [data, total] = await Promise.all([
      qb
        .clone()
        .orderBy(`e.${sortCol}`, orderDir, 'NULLS LAST')
        .limit(limit)
        .offset(offset)
        .getMany(),
      qb.clone().getCount(),
    ]);

    return new PaginatedResponse(data, total, page, limit);
  }

  async findById(entityId: string): Promise<EntityRow | null> {
    return this.cached<EntityRow | null>(`id:${entityId}`, CACHE_TTL_MS, async () => {
      return this.ds.getRepository(EntityRow).findOne({ where: { entity_id: entityId } });
    });
  }

  async findCoOccurrences(entityId: string, limit = 20): Promise<CoOccurrence[]> {
    const safeLimit = Math.min(limit, 100);

    return this.ds.query(
      `SELECT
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
      WHERE em1.entity_id = $1
      GROUP BY e.entity_id, e.entity_type, e.name, e.normalized, e.mention_count
      ORDER BY co_occurrence_count DESC
      LIMIT $2`,
      [entityId, safeLimit]
    );
  }

  async findMentioningAccounts(entityId: string, limit = 20): Promise<MentioningAccount[]> {
    const safeLimit = Math.min(limit, 100);

    return this.ds.query(
      `SELECT
        o.platform_author_id,
        o.platform::text AS platform,
        count(*)::int AS mention_count
      FROM entity_mentions em
      JOIN observations o ON o.observation_id = em.observation_id
      WHERE em.entity_id = $1
      GROUP BY o.platform_author_id, o.platform
      ORDER BY mention_count DESC
      LIMIT $2`,
      [entityId, safeLimit]
    );
  }

  async findObservations(entityId: string, limit = 500): Promise<unknown[]> {
    const safeLimit = Math.min(limit, 1000);

    return this.cached<unknown[]>(`obs:${entityId}`, CACHE_TTL_MS, async () => {
      return this.ds.query(
        `SELECT
          o.observation_id,
          o.observed_at,
          o.cc_sentiment AS sentiment
        FROM entity_mentions em
        JOIN observations o ON o.observation_id = em.observation_id
        WHERE em.entity_id = $1
          AND o.observed_at IS NOT NULL
        ORDER BY o.observed_at DESC
        LIMIT $2`,
        [entityId, safeLimit]
      );
    });
  }

  async getGraph(minMentions = 1, limit = 200, entityType?: string): Promise<EntityGraph> {
    const safeLimit = Math.min(limit, 500);

    const nodeParams: unknown[] = [minMentions];
    let typeFilter = '';
    if (entityType) {
      nodeParams.push(entityType);
      typeFilter = `AND entity_type = $${nodeParams.length}`;
    }
    nodeParams.push(safeLimit);
    const nodeLimitIdx = nodeParams.length;

    const nodes: GraphNode[] = await this.ds.query(
      `SELECT
        entity_id,
        entity_type,
        name,
        mention_count,
        unique_accounts
      FROM entities
      WHERE mention_count >= $1 ${typeFilter}
      ORDER BY unique_accounts DESC, mention_count DESC
      LIMIT $${nodeLimitIdx}`,
      nodeParams
    );

    if (nodes.length === 0) {
      return { nodes, edges: [] };
    }

    // Edges are gated by NODE visibility only: an edge is shown whenever BOTH
    // of its endpoints are in the returned node set — never dropped because an
    // individual endpoint sits below the mention threshold.  (The previous
    // query required each endpoint to independently clear `minMentions`, which
    // erased every relationship as soon as one side was a low-mention entity.)
    // Weights come from the persisted cooccurrence graph in `entity_edges`
    // (kept in sync by graph-features), so we don't recompute them per request.
    const nodeIds = nodes.map((n) => n.entity_id);
    const edges: GraphEdge[] = await this.ds.query(
      `SELECT
        source_entity_id AS source,
        target_entity_id AS target,
        edge_type,
        weight
      FROM entity_edges
      WHERE source_entity_id = ANY($1::uuid[])
        AND target_entity_id = ANY($1::uuid[])
      ORDER BY weight DESC
      LIMIT $2`,
      [nodeIds, safeLimit]
    );

    return { nodes, edges };
  }
}
