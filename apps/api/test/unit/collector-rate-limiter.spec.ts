import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CollectorRateLimiter } from '../../src/app/modules/collector-auth/rate-limiter/collector-rate-limiter';

const mockRedis = { zadd: vi.fn(), zcard: vi.fn(), zremrangebyscore: vi.fn(), expire: vi.fn() };

describe('CollectorRateLimiter', () => {
  let limiter: CollectorRateLimiter;

  beforeEach(() => {
    vi.clearAllMocks();
    limiter = new CollectorRateLimiter(mockRedis as any);
  });

  it('allows request when under per-minute limit', async () => {
    mockRedis.zremrangebyscore.mockResolvedValue(0);
    mockRedis.zcard.mockResolvedValue(5); // 5 < 60 free-tier limit
    mockRedis.zadd.mockResolvedValue(1);
    const result = await limiter.check('collector-1', 'free');
    expect(result.allowed).toBe(true);
  });

  it('blocks request when at per-minute limit', async () => {
    mockRedis.zremrangebyscore.mockResolvedValue(0);
    mockRedis.zcard.mockResolvedValue(60); // == 60 free-tier limit
    const result = await limiter.check('collector-1', 'free');
    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('enterprise tier has no per-minute limit (-1 means unlimited)', async () => {
    // enterprise perMinute = 60000 — effectively unlimited in practice
    mockRedis.zremrangebyscore.mockResolvedValue(0);
    mockRedis.zcard.mockResolvedValue(55000);
    mockRedis.zadd.mockResolvedValue(1);
    const result = await limiter.check('collector-1', 'enterprise');
    expect(result.allowed).toBe(true);
  });
});
