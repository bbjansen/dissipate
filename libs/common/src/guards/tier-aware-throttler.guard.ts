// libs/common/guards/tier-aware-throttler.guard.ts
import { ExecutionContext, Injectable } from '@nestjs/common';
import {
  ThrottlerGuard,
  ThrottlerOptions,
  ThrottlerGetTrackerFunction,
  ThrottlerGenerateKeyFunction,
} from '@nestjs/throttler';
import { CollectorApiKeyPayload } from './api-key.guard';

const TIER_TTL_SECONDS = 1;

const TIER_LIMITS: Record<string, number> = {
  free: 1,
  pro: 10,
  analyst: 50,
  enterprise: 1000,
};

@Injectable()
export class TierAwareThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const payload = (req as any).collectorPayload as CollectorApiKeyPayload | undefined;
    if (payload?.collectorId) {
      return `throttle:collector:${payload.collectorId}`;
    }
    return `throttle:ip:${(req as any).ip ?? 'unknown'}`;
  }

  async handleRequest(
    context: ExecutionContext,
    _limit: number,
    _ttl: number,
    throttler: ThrottlerOptions,
    getTracker: ThrottlerGetTrackerFunction,
    generateKey: ThrottlerGenerateKeyFunction
  ): Promise<boolean> {
    const req = context.switchToHttp().getRequest<any>();
    const payload = req.collectorPayload as CollectorApiKeyPayload | undefined;

    const tier = payload?.tier ?? 'free';
    const effectiveLimit = TIER_LIMITS[tier] ?? TIER_LIMITS['free'] ?? 1;

    return super.handleRequest(
      context,
      effectiveLimit,
      TIER_TTL_SECONDS,
      throttler,
      getTracker,
      generateKey
    );
  }
}
