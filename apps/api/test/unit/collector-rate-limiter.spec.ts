import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CollectorRateLimiter } from '../../src/app/modules/collector-auth/rate-limiter/collector-rate-limiter';

/**
 * Re-authored for the atomic-Lua era CollectorRateLimiter.
 *
 * The pre-refactor spec mocked the discrete `zadd` / `zcard` /
 * `zremrangebyscore` calls; the current implementation issues a single
 * `redis.eval(<lua>, ...)` for the sliding-window check (returns 1 when
 * allowed, 0 when denied) followed by `redis.incr` / `redis.expire` for
 * the per-day counter.  Mock that exact surface.
 */
describe('CollectorRateLimiter', () => {
  let limiter: CollectorRateLimiter;
  let mockRedis: {
    eval: ReturnType<typeof vi.fn>;
    incr: ReturnType<typeof vi.fn>;
    decr: ReturnType<typeof vi.fn>;
    expire: ReturnType<typeof vi.fn>;
    ttl: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockRedis = {
      eval: vi.fn(),
      incr: vi.fn().mockResolvedValue(1),
      decr: vi.fn().mockResolvedValue(0),
      expire: vi.fn().mockResolvedValue(1),
      ttl: vi.fn().mockResolvedValue(60),
    };
    // ioredis's typed surface is wider than what the limiter actually uses;
    // cast through unknown to satisfy the constructor signature.
    limiter = new CollectorRateLimiter(mockRedis as unknown as never);
  });

  it('allows the request when the sliding-window Lua returns 1 and the daily counter is fresh', async () => {
    mockRedis.eval.mockResolvedValue(1); // sliding-window allowed
    mockRedis.incr.mockResolvedValue(1); // first request today

    const result = await limiter.check('collector-1', 'free');

    expect(result.allowed).toBe(true);
    expect(mockRedis.eval).toHaveBeenCalledOnce();
    // first-of-day path sets the end-of-day TTL
    expect(mockRedis.expire).toHaveBeenCalled();
  });

  it('blocks the request when the sliding-window Lua returns 0 (per-minute cap hit)', async () => {
    mockRedis.eval.mockResolvedValue(0);

    const result = await limiter.check('collector-1', 'free');

    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBe(60);
    // daily counter must NOT increment when per-minute already denied
    expect(mockRedis.incr).not.toHaveBeenCalled();
  });

  it('blocks the request when the daily quota is exceeded and rolls back the increment', async () => {
    mockRedis.eval.mockResolvedValue(1); // per-minute fine
    mockRedis.incr.mockResolvedValue(1_001); // over the free-tier daily cap (1_000)
    mockRedis.ttl.mockResolvedValue(3_600);

    const result = await limiter.check('collector-1', 'free');

    expect(result.allowed).toBe(false);
    expect(mockRedis.decr).toHaveBeenCalled();
    expect(result.retryAfterSeconds).toBe(3_600);
  });

  it('enterprise tier has an effectively-unlimited per-day quota', async () => {
    mockRedis.eval.mockResolvedValue(1);

    const result = await limiter.check('collector-1', 'enterprise');

    expect(result.allowed).toBe(true);
    // perDayObservations < 0 short-circuits the counter branch
    expect(mockRedis.incr).not.toHaveBeenCalled();
  });
});
