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

@Injectable()
export class CollectorRateLimiter {
  constructor(@Inject(REDIS_RATELIMIT_CONNECTION) private readonly redis: Redis) {}

  async check(collectorId: string, tier: CollectorTier): Promise<CheckResult> {
    const config = TIER_LIMITS[tier];
    const now = Date.now();
    const windowStart = now - 60_000;
    const key = `ratelimit:minute:${collectorId}`;

    await this.redis.zremrangebyscore(key, '-inf', windowStart);
    const count = await this.redis.zcard(key);

    if (count >= config.perMinute) {
      return { allowed: false, retryAfterSeconds: 60 };
    }

    await this.redis.zadd(key, now, `${now}-${Math.random()}`);
    await this.redis.expire(key, 120); // 2× window for cleanup
    return { allowed: true };
  }
}
