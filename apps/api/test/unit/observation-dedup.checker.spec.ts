import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ObservationDedupChecker } from '../../src/app/modules/observation/dedup/observation-dedup.checker';
import type { CacheService } from '@dissipate/common/cache/cache.service';
import type { EventRepository } from '../../src/app/modules/observation/repositories/event.repository';

/**
 * Re-authored for the TypeORM-era ObservationDedupChecker (sub-project B).
 *
 * The pre-refactor spec mocked a raw ioredis client (`{ get, set }`); the
 * current implementation injects a CacheService whose `get()` returns
 * `undefined` (not `null`) on cache miss. Aligning the mock surface to the
 * actual collaborator keeps the spec honest about the cache-miss / cache-hit
 * branches.
 */
describe('ObservationDedupChecker', () => {
  let checker: ObservationDedupChecker;
  let mockCache: {
    get: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
  };
  let mockEventRepo: {
    findByPayloadHash: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockCache = {
      get: vi.fn(),
      set: vi.fn().mockResolvedValue(undefined),
    };
    mockEventRepo = {
      findByPayloadHash: vi.fn(),
    };
    checker = new ObservationDedupChecker(
      mockCache as unknown as CacheService,
      mockEventRepo as unknown as EventRepository
    );
  });

  it('returns isDuplicate=true on cache hit and skips the DB lookup', async () => {
    mockCache.get.mockResolvedValue('1');

    const result = await checker.check('x_twitter', 'author-1', 'post-123');

    expect(result.isDuplicate).toBe(true);
    expect(mockEventRepo.findByPayloadHash).not.toHaveBeenCalled();
  });

  it('returns isDuplicate=false on cache miss + DB miss and backfills the cache', async () => {
    mockCache.get.mockResolvedValue(undefined);
    mockEventRepo.findByPayloadHash.mockResolvedValue(null);

    const result = await checker.check('x_twitter', 'author-1', 'post-456');

    expect(result.isDuplicate).toBe(false);
    expect(mockEventRepo.findByPayloadHash).toHaveBeenCalledOnce();
    expect(mockCache.set).toHaveBeenCalled();
  });

  it('returns isDuplicate=true on cache miss + DB hit and backfills the cache', async () => {
    mockCache.get.mockResolvedValue(undefined);
    mockEventRepo.findByPayloadHash.mockResolvedValue({ event_id: 'existing' } as never);

    const result = await checker.check('x_twitter', 'author-1', 'post-789');

    expect(result.isDuplicate).toBe(true);
    expect(mockCache.set).toHaveBeenCalled();
  });

  it('produces a stable contentHash for (platform, author, post)', async () => {
    mockCache.get.mockResolvedValue(undefined);
    mockEventRepo.findByPayloadHash.mockResolvedValue(null);

    const a = await checker.check('x_twitter', 'author-1', 'post-1');
    const b = await checker.check('x_twitter', 'author-1', 'post-1');

    expect(a.contentHash).toBe(b.contentHash);
    expect(a.contentHash).toMatch(/^[0-9a-f]{64}$/);
  });
});
