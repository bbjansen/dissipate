import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RedisHealthIndicator } from '../../../../../libs/common/health/redis.health';

describe('RedisHealthIndicator', () => {
  let indicator: RedisHealthIndicator;
  let mockCache: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockCache = { set: vi.fn(), get: vi.fn(), del: vi.fn() };
    indicator = new RedisHealthIndicator(mockCache);
  });

  it('should report healthy when cache set/get works', async () => {
    mockCache.set.mockResolvedValueOnce(undefined);
    mockCache.get.mockResolvedValueOnce('1');
    mockCache.del.mockResolvedValueOnce(undefined);
    const result = await indicator.isHealthy('redis');
    expect(result).toEqual({ redis: { status: 'up' } });
  });

  it('should throw when cache is unreachable', async () => {
    mockCache.set.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(indicator.isHealthy('redis')).rejects.toThrow();
  });
});
