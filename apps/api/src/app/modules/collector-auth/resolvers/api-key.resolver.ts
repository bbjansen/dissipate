import { Injectable, Inject } from '@nestjs/common';
import { createHash } from 'crypto';
import type { Redis } from 'ioredis';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { REDIS_CONNECTION, DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { CollectorMetaDto } from '../dto/collector-meta.dto';
import { sql } from 'drizzle-orm';

const API_KEY_CACHE_TTL_S = 60;

@Injectable()
export class ApiKeyResolver {
  constructor(
    @Inject(REDIS_CONNECTION) private readonly redis: Redis,
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async resolve(rawKey: string): Promise<CollectorMetaDto | null> {
    const keyHash = createHash('sha256').update(rawKey).digest('hex');
    const cacheKey = `apikey:${keyHash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as CollectorMetaDto;
    }

    // Query PostgreSQL for the hashed key
    // Assumes a `collectors` table with columns: collector_id, api_key_hash, tier, trust_score, active, deleted_at
    const rows = await this.db.execute<{
      collector_id: string; tier: string; trust_score: number; active: boolean;
    }>(
      sql`SELECT collector_id, tier, trust_score, active
          FROM collectors
          WHERE api_key_hash = ${keyHash} AND deleted_at IS NULL
          LIMIT 1`,
    );

    const row = (rows as any).rows?.[0];
    if (!row || !row.active) return null;

    const meta: CollectorMetaDto = {
      collector_id: row.collector_id,
      tier: row.tier as CollectorMetaDto['tier'],
      trust_score: row.trust_score,
    };

    await this.redis.set(cacheKey, JSON.stringify(meta), 'EX', API_KEY_CACHE_TTL_S);
    return meta;
  }
}
