import { Injectable, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { CollectorMetaDto, CollectorTier } from '../dto/collector-meta.dto';
import { computeApiKeyLookupHash } from '@dissipate/crypto/api-key-hash';

const API_KEY_CACHE_TTL_MS = 60_000;

function hashCacheKey(rawKey: string): string {
  return `apikey:${createHash('sha256').update(rawKey).digest('hex').slice(0, 16)}`;
}

const TRUST_TIER_MAP: Record<string, CollectorTier> = {
  unverified: 'free',
  provisional: 'free',
  trusted: 'pro',
  verified: 'analyst',
  institutional: 'enterprise',
};

/**
 * Resolves an `X-API-Key` header to a CollectorMetaDto via a single
 * peppered-HMAC lookup against `collectors.api_key_lookup_hash`. The pepper
 * is mandatory — a missing pepper at startup is a hard error so we never
 * silently fall back to an unpeppered lookup.
 */
@Injectable()
export class ApiKeyResolver implements OnModuleInit {
  private pepper!: string;

  constructor(
    private readonly cache: CacheService,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService
  ) {}

  onModuleInit(): void {
    const pepper = this.config.get<string>('API_KEY_LOOKUP_PEPPER');
    if (!pepper || !/^[0-9a-fA-F]{64}$/.test(pepper)) {
      throw new Error(
        'API_KEY_LOOKUP_PEPPER must be a 64-hex-char (32-byte) secret. ' +
          'Generate one with: openssl rand -hex 32'
      );
    }
    this.pepper = pepper;
  }

  async resolve(rawKey: string): Promise<CollectorMetaDto | null> {
    const lookup = computeApiKeyLookupHash(rawKey, this.pepper);
    const cacheKey = hashCacheKey(rawKey);

    return this.cache.getOrSet<CollectorMetaDto | null>(
      cacheKey,
      API_KEY_CACHE_TTL_MS,
      async () => {
        const rows: Array<{
          collector_id: string;
          trust_tier: string;
          trust_score: number;
          active: boolean;
        }> = await this.ds.query(
          `SELECT collector_id, trust_tier, trust_score, active
         FROM collectors
         WHERE api_key_lookup_hash = $1
           AND deleted_at IS NULL
         LIMIT 1`,
          [lookup]
        );

        const row = rows[0];
        if (!row || !row.active) return null;

        return {
          collector_id: row.collector_id,
          tier: TRUST_TIER_MAP[row.trust_tier] ?? 'free',
          trust_score: row.trust_score,
        };
      }
    );
  }
}
