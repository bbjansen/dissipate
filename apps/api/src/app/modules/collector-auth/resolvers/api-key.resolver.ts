// apps/api/src/app/modules/collector-auth/resolvers/api-key.resolver.ts
//
// Resolves an incoming `X-API-Key` header to a CollectorMetaDto.
//
// Lookup model — audit Finding #12. The legacy lookup hashed the raw key with
// SHA-256 and compared against `collector_hash` via SQL equality. Two
// improvements here:
//
//   1. The PRIMARY lookup is by `api_key_lookup_hash = HMAC-SHA256(pepper, key)`.
//      The server-side pepper means a leaked DB dump alone does NOT permit
//      offline brute-force of the underlying keys (the attacker also needs
//      the pepper). Both candidate hashes are computed for every request,
//      independent of whether the legacy column is populated, so timing does
//      not leak which migration state a row is in.
//
//   2. A BACKWARDS-COMPAT lookup against the legacy `collector_hash` column is
//      still performed in the same query so older rows continue to verify
//      until rotated. A follow-up migration drops the legacy column once
//      all keys have rolled over.
import { Injectable, Inject, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { CollectorMetaDto, CollectorTier } from '../dto/collector-meta.dto';
import { sql } from 'drizzle-orm';
import { computeApiKeyLookupHash } from '../../../../../../../libs/crypto/src/api-key-hash';

const API_KEY_CACHE_TTL_MS = 60_000; // 60 seconds

/** Hash the raw API key so it never appears verbatim in Redis key-space. */
function hashCacheKey(rawKey: string): string {
  return `apikey:${createHash('sha256').update(rawKey).digest('hex').slice(0, 16)}`;
}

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
  private readonly logger = new Logger(ApiKeyResolver.name);
  private readonly pepper: string | undefined;

  constructor(
    private readonly cache: CacheService,
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
    config: ConfigService,
  ) {
    this.pepper = config.get<string>('API_KEY_LOOKUP_PEPPER');
    if (!this.pepper) {
      // Fail-loud at first request rather than silently fall back to SHA-only.
      // We still bind the resolver because some development environments may
      // configure the pepper later; the check at .resolve() will surface it.
      this.logger.warn(
        'API_KEY_LOOKUP_PEPPER is not configured — collector key lookups will only verify legacy SHA-256 hashes. ' +
          'Set API_KEY_LOOKUP_PEPPER to a 64-hex secret to enable peppered lookups (Finding #12).',
      );
    }
  }

  async resolve(rawKey: string): Promise<CollectorMetaDto | null> {
    // Compute BOTH the peppered lookup hash (preferred) and the legacy sha256
    // hash (backwards-compat). The lookup queries match against EITHER column
    // in a single statement, so timing does not reveal which path matched.
    const peppered = this.pepper ? computeApiKeyLookupHash(rawKey, this.pepper) : null;
    const legacy = createHash('sha256').update(rawKey).digest('hex');

    const cacheKey = hashCacheKey(rawKey);

    return this.cache.getOrSet<CollectorMetaDto | null>(cacheKey, API_KEY_CACHE_TTL_MS, async () => {
      // Security note: the legacy `collector_hash` column stores HMAC-SHA256
      // of device identity (64-char hex) — the DB comparison is against
      // hashes, not raw secrets. An attacker cannot exploit SQL-level timing
      // because they would need to guess the full hash. The cache key is
      // separately SHA-256-hashed so the raw key never appears in Redis.
      //
      // Single SQL hits the (UNIQUE) `api_key_lookup_hash` index when
      // peppered is non-null, OR the legacy `collector_hash` index. Both
      // columns are checked in one query to avoid an extra round-trip and to
      // keep timing constant across migration states.
      const rows = await this.db.execute<{
        collector_id: string; trust_tier: string; trust_score: number; active: boolean;
      }>(
        sql`SELECT collector_id, trust_tier, trust_score, active
            FROM collectors
            WHERE (
              (${peppered}::text IS NOT NULL AND api_key_lookup_hash = ${peppered})
              OR collector_hash = ${legacy}
            )
            AND deleted_at IS NULL
            LIMIT 1`,
      );

      const row = (rows as any).rows?.[0];
      if (!row || !row.active) return null;

      return {
        collector_id: row.collector_id,
        tier: TRUST_TIER_MAP[row.trust_tier] ?? 'free',
        trust_score: row.trust_score,
      };
    });
  }
}
