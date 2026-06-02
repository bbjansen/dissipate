import { Inject, Logger, Optional } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';
import { CacheService } from '../cache/cache.service';
import { PaginatedQuery, PaginatedResponse, CursorPaginatedResponse } from './pagination.dto';

export abstract class BaseRepository {
  protected readonly logger = new Logger(this.constructor.name);

  /**
   * Cache key prefix for this repository. Used to namespace cache keys.
   * Example: 'campaign', 'account', 'vote'
   */
  protected abstract readonly cachePrefix: string;

  constructor(
    @Inject(DRIZZLE_CONNECTION) protected readonly db: NodePgDatabase,
    @Optional() protected readonly cache?: CacheService,
  ) {}

  /**
   * Cache-aside helper. Checks cache first, calls factory on miss, caches result.
   * Automatically prefixes key with this repository's cachePrefix.
   * When no CacheService is injected, calls factory directly (no-op cache).
   */
  protected async cached<T>(key: string, ttlMs: number, factory: () => Promise<T>): Promise<T> {
    const prefixedKey = `${this.cachePrefix}:${key}`;
    if (!this.cache) return factory();
    return this.cache.getOrSet<T>(prefixedKey, ttlMs, factory);
  }

  /**
   * Invalidate a cached key. Automatically prefixes with cachePrefix.
   */
  protected async invalidate(key: string): Promise<void> {
    await this.cache?.del(`${this.cachePrefix}:${key}`);
  }

  /**
   * Build a PaginatedResponse from query results.
   * Use this in repository methods that return paginated data.
   */
  protected buildPaginatedResponse<T>(
    items: T[],
    total: number,
    query: PaginatedQuery,
  ): PaginatedResponse<T> {
    return new PaginatedResponse(items, total, query.page, query.limit);
  }

  /**
   * Build a CursorPaginatedResponse from query results.
   * Pass the requested limit so hasMore can be derived, and a function
   * to extract the cursor value from the last item.
   */
  protected buildCursorPaginatedResponse<T>(
    data: T[],
    requestedLimit: number,
    cursorExtractor: (item: T) => string,
  ): CursorPaginatedResponse<T> {
    const hasMore = data.length === requestedLimit;
    const nextCursor = hasMore && data.length > 0
      ? cursorExtractor(data[data.length - 1]!)
      : null;
    return new CursorPaginatedResponse(data, nextCursor, hasMore);
  }
}
