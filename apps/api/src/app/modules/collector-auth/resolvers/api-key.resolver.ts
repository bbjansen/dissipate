import { Injectable, Inject } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { REDIS_CONNECTION, DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { CollectorMetaDto, CollectorTier } from '../dto/collector-meta.dto';
import { sql } from 'drizzle-orm';

const API_KEY_CACHE_TTL_S = 60;

// Maps DB trust_tier enum → product rate-limit tier
const TRUST_TIER_MAP: Record<string, CollectorTier> = {
  unverified:   'free',
  provisional:  'free',
  trusted:      'pro',
  verified:     'analyst',
  institutional: 'enterprise',
};

@Injectable()
export class ApiKeyResolver {
  constructor(
    @Inject(REDIS_CONNECTION) private readonly redis: Redis,
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async resolve(rawKey: string): Promise<CollectorMetaDto | null> {
    const cacheKey = `apikey:${rawKey}`;

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as CollectorMetaDto;
    }

    // collector_hash is the HMAC-SHA256 of device identity — used directly as the API key.
    // The extension sends this value in the X-API-Key header without any additional hashing.
    const rows = await this.db.execute<{
      collector_id: string; trust_tier: string; trust_score: number; active: boolean;
    }>(
      sql`SELECT collector_id, trust_tier, trust_score, active
          FROM collectors
          WHERE collector_hash = ${rawKey} AND deleted_at IS NULL
          LIMIT 1`,
    );

    const row = (rows as any).rows?.[0];
    if (!row || !row.active) return null;

    const meta: CollectorMetaDto = {
      collector_id: row.collector_id,
      tier: TRUST_TIER_MAP[row.trust_tier] ?? 'free',
      trust_score: row.trust_score,
    };

    await this.redis.set(cacheKey, JSON.stringify(meta), 'EX', API_KEY_CACHE_TTL_S);
    return meta;
  }
}
