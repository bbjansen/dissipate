import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CacheService } from '../../../../../libs/common/cache/cache.service';
import { BaseRepository } from '../../../../../libs/common/database/base.repository';
import { PaginatedQuery } from '../../../../../libs/common/database/pagination.dto';

// Create a concrete implementation for testing
class TestRepository extends BaseRepository {
  protected readonly cachePrefix = 'test';

  public async testCached<T>(key: string, ttlMs: number, factory: () => Promise<T>): Promise<T> {
    return this.cached(key, ttlMs, factory);
  }

  public async testInvalidate(key: string): Promise<void> {
    return this.invalidate(key);
  }

  public testBuildPaginatedResponse<T>(items: T[], total: number, query: PaginatedQuery) {
    return this.buildPaginatedResponse(items, total, query);
  }
}

describe('BaseRepository', () => {
  let repo: TestRepository;
  let mockDb: any;
  let mockCache: {
    get: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
    del: ReturnType<typeof vi.fn>;
    getOrSet: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockDb = { select: vi.fn(), insert: vi.fn() };
    mockCache = {
      get: vi.fn(),
      set: vi.fn(),
      del: vi.fn(),
      getOrSet: vi.fn(),
    };
    repo = new TestRepository(mockDb, mockCache as unknown as CacheService);
  });

  describe('cached', () => {
    it('should return cached value with prefixed key', async () => {
      mockCache.getOrSet.mockResolvedValueOnce({ id: '1' });
      const factory = vi.fn();
      const result = await repo.testCached('key:1', 60_000, factory);
      expect(result).toEqual({ id: '1' });
      expect(mockCache.getOrSet).toHaveBeenCalledWith('test:key:1', 60_000, factory);
    });

    it('should call factory directly when no cache service', async () => {
      const repoNoCache = new TestRepository(mockDb, undefined);
      const factory = vi.fn().mockResolvedValueOnce('direct');
      const result = await repoNoCache.testCached('key', 60_000, factory);
      expect(result).toBe('direct');
      expect(factory).toHaveBeenCalledTimes(1);
    });
  });

  describe('invalidate', () => {
    it('should delete prefixed key from cache', async () => {
      mockCache.del.mockResolvedValueOnce(undefined);
      await repo.testInvalidate('key:1');
      expect(mockCache.del).toHaveBeenCalledWith('test:key:1');
    });

    it('should do nothing when no cache service', async () => {
      const repoNoCache = new TestRepository(mockDb, undefined);
      await expect(repoNoCache.testInvalidate('key')).resolves.not.toThrow();
    });
  });

  describe('buildPaginatedResponse', () => {
    it('should build response with correct metadata', () => {
      const query = Object.assign(new PaginatedQuery(), { page: 2, limit: 10 });
      const response = repo.testBuildPaginatedResponse(['a', 'b'], 25, query);
      expect(response.items).toEqual(['a', 'b']);
      expect(response.total).toBe(25);
      expect(response.page).toBe(2);
      expect(response.limit).toBe(10);
      expect(response.totalPages).toBe(3);
      expect(response.hasNextPage).toBe(true);
      expect(response.hasPreviousPage).toBe(true);
    });
  });
});
