import { Injectable, Inject } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_RATELIMIT_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { CollectorTier } from '../dto/collector-meta.dto';

interface RateLimitConfig { perMinute: number; perDayObservations: number; }
interface CheckResult { allowed: boolean; retryAfterSeconds?: number; }

const TIER_LIMITS: Record<CollectorTier, RateLimitConfig> = {
  free:       { perMinute: 60,     perDayObservations: 1_000   },
  pro:        { perMinute: 600,    perDayObservations: 50_000  },
  analyst:    { perMinute: 3_000,  perDayObservations: 500_000 },
  enterprise: { perMinute: 60_000, perDayObservations: -1      },
};

/**
 * Lua script that performs sliding-window rate-limit check + increment atomically.
 *
 * KEYS[1]  – sorted-set key (e.g. ratelimit:minute:<id>)
 * ARGV[1]  – window start timestamp (ms)
 * ARGV[2]  – current timestamp (ms)
 * ARGV[3]  – max allowed count
 * ARGV[4]  – unique member value
 * ARGV[5]  – key TTL in seconds
 *
 * Returns 1 if allowed, 0 if denied.
 */
const SLIDING_WINDOW_LUA = `
  redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
  local count = redis.call('ZCARD', KEYS[1])
  if count >= tonumber(ARGV[3]) then
    return 0
  end
  redis.call('ZADD', KEYS[1], ARGV[2], ARGV[4])
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[5]))
  return 1
`;

const SECONDS_PER_DAY = 86_400;

@Injectable()
export class CollectorRateLimiter {
  constructor(@Inject(REDIS_RATELIMIT_CONNECTION) private readonly redis: Redis) {}

  async check(collectorId: string, tier: CollectorTier): Promise<CheckResult> {
    const config = TIER_LIMITS[tier];
    const now = Date.now();

    // --- Per-minute sliding window (atomic via Lua) ---
    const minuteKey = `ratelimit:minute:${collectorId}`;
    const windowStart = now - 60_000;
    const member = `${now}-${Math.random()}`;

    // ioredis .eval() executes a server-side Lua script inside Redis — this is
    // NOT JavaScript eval().  It is the standard way to run atomic multi-step
    // operations in Redis without race conditions.
    const minuteAllowed = await this.redis.eval(
      SLIDING_WINDOW_LUA,
      1,
      minuteKey,
      windowStart,
      now,
      config.perMinute,
      member,
      120, // 2× window for cleanup
    );

    if (minuteAllowed === 0) {
      return { allowed: false, retryAfterSeconds: 60 };
    }

    // --- Per-day counter (skip for enterprise / unlimited tiers) ---
    if (config.perDayObservations > 0) {
      const dayKey = `ratelimit:day:${collectorId}`;
      const count = await this.redis.incr(dayKey);

      // First increment → set expiry to end-of-day UTC
      if (count === 1) {
        const nowDate = new Date(now);
        const endOfDay = new Date(Date.UTC(
          nowDate.getUTCFullYear(),
          nowDate.getUTCMonth(),
          nowDate.getUTCDate() + 1,
        ));
        const ttl = Math.ceil((endOfDay.getTime() - now) / 1_000);
        await this.redis.expire(dayKey, Math.min(ttl, SECONDS_PER_DAY));
      }

      if (count > config.perDayObservations) {
        // Already incremented — roll back so the counter stays accurate
        await this.redis.decr(dayKey);
        const ttl = await this.redis.ttl(dayKey);
        return { allowed: false, retryAfterSeconds: ttl > 0 ? ttl : SECONDS_PER_DAY };
      }
    }

    return { allowed: true };
  }
}
