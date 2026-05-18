import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ObservationDedupChecker } from '../../src/app/modules/observation/dedup/observation-dedup.checker';

const mockRedis = { get: vi.fn(), set: vi.fn() };
const mockEventRepo = { findByPayloadHash: vi.fn() };

describe('ObservationDedupChecker', () => {
  let checker: ObservationDedupChecker;

  beforeEach(() => {
    vi.clearAllMocks();
    checker = new ObservationDedupChecker(mockRedis as any, mockEventRepo as any);
  });

  it('returns isDuplicate=true on Redis cache hit', async () => {
    mockRedis.get.mockResolvedValue('1');
    const result = await checker.check('x_twitter', 'author-1', 'post-123');
    expect(result.isDuplicate).toBe(true);
    expect(mockEventRepo.findByPayloadHash).not.toHaveBeenCalled();
  });

  it('returns isDuplicate=false and sets cache on cache miss + DB miss', async () => {
    mockRedis.get.mockResolvedValue(null);
    mockEventRepo.findByPayloadHash.mockResolvedValue(null);
    const result = await checker.check('x_twitter', 'author-1', 'post-456');
    expect(result.isDuplicate).toBe(false);
    expect(mockRedis.set).toHaveBeenCalled();
  });

  it('returns isDuplicate=true on cache miss + DB hit', async () => {
    mockRedis.get.mockResolvedValue(null);
    mockEventRepo.findByPayloadHash.mockResolvedValue({ event_id: 'existing' });
    const result = await checker.check('x_twitter', 'author-1', 'post-789');
    expect(result.isDuplicate).toBe(true);
    expect(mockRedis.set).toHaveBeenCalled(); // backfill cache
  });
});
