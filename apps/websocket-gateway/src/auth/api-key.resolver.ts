import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { createHash } from 'crypto';
import { createClient, type RedisClientType } from 'redis';
import { LRUCache } from 'lru-cache';

// Sentinel wrapper to allow null values in LRUCache (which constrains to object types)
interface CacheEntry {
  meta: CollectorMeta | null;
}

export interface CollectorMeta {
  collectorId: string;
  tier: string;
}

export interface ApiKeyResolverOptions {
  databaseUrl: string;
  redisUrl: string;
  cacheTtlMs: number;
  cacheMaxSize: number;
}

@Injectable()
export class ApiKeyResolver implements OnModuleInit {
  private readonly logger = new Logger(ApiKeyResolver.name);
  private readonly cache: LRUCache<string, CacheEntry>;
  private redisClient!: RedisClientType;

  // db is injected so tests can substitute a mock
  constructor(
    private readonly options: ApiKeyResolverOptions,
    private readonly db: {
      queryCollectorByKeyHash: (
        hash: string
      ) => Promise<{ collector_id: string; tier: string; is_active: boolean } | undefined>;
    }
  ) {
    this.cache = new LRUCache<string, CacheEntry>({
      max: options.cacheMaxSize,
      ttl: options.cacheTtlMs,
    });
  }

  async onModuleInit() {
    this.redisClient = createClient({ url: this.options.redisUrl }) as RedisClientType;
    this.redisClient.on('error', (err: Error) =>
      this.logger.error({ event: 'redis_revocation_error', message: err.message })
    );
    await this.redisClient.connect();
  }

  async resolve(rawApiKey: string): Promise<CollectorMeta | null> {
    const hash = this.sha256(rawApiKey);

    const cached = this.cache.get(hash);
    if (cached !== undefined) {
      if (cached.meta === null) return null;
      return await this.checkRevocation(cached.meta);
    }

    const row = await this.db.queryCollectorByKeyHash(hash);
    if (!row || !row.is_active) {
      this.cache.set(hash, { meta: null });
      return null;
    }

    const meta: CollectorMeta = { collectorId: row.collector_id, tier: row.tier };
    this.cache.set(hash, { meta });
    return await this.checkRevocation(meta);
  }

  private async checkRevocation(meta: CollectorMeta): Promise<CollectorMeta | null> {
    try {
      const revoked = await this.redisClient.get(`revoked:${meta.collectorId}`);
      if (revoked !== null) return null;
    } catch {
      // Redis unavailable: fail closed — reject the connection.
      // A compromised or revoked key must never be allowed through when
      // the revocation store is unreachable.
      this.logger.error({
        event: 'revocation_check_failed_closed',
        collectorId: meta.collectorId,
        message: 'Redis unreachable — rejecting connection (fail-closed)',
      });
      return null;
    }
    return meta;
  }

  private sha256(input: string): string {
    return createHash('sha256').update(input).digest('hex');
  }

  invalidateCacheEntry(rawApiKey: string): void {
    const hash = this.sha256(rawApiKey);
    this.cache.delete(hash);
  }
}
