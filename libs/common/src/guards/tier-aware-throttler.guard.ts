// libs/common/guards/tier-aware-throttler.guard.ts
import { Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerRequest } from '@nestjs/throttler';
import { CollectorApiKeyPayload } from './api-key.guard';

const TIER_TTL_SECONDS = 1;
const TIER_TTL_MS = TIER_TTL_SECONDS * 1000;

const TIER_LIMITS: Record<string, number> = {
  free: 1,
  pro: 10,
  analyst: 50,
  enterprise: 1000,
};

@Injectable()
export class TierAwareThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- request augmentation (collectorPayload) is not centrally typed; out of D1 scope.
    const payload = (req as any).collectorPayload as CollectorApiKeyPayload | undefined;
    if (payload?.collectorId) {
      return `throttle:collector:${payload.collectorId}`;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- request.ip is not surfaced by the Nest http abstraction; out of D1 scope.
    return `throttle:ip:${(req as any).ip ?? 'unknown'}`;
  }

  // E §6.6: @nestjs/throttler v6 collapsed handleRequest's six positional
  // params into a single ThrottlerRequest object. The override now reads the
  // tier off the request, overrides limit/ttl, and delegates to super.
  protected async handleRequest(requestProps: ThrottlerRequest): Promise<boolean> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- request augmentation (collectorPayload) is not centrally typed; out of D1 scope.
    const req = requestProps.context.switchToHttp().getRequest<any>();
    const payload = req.collectorPayload as CollectorApiKeyPayload | undefined;

    // Tier limits apply to collector (API-key) traffic only. Everything else
    // — dashboard, auth, privacy — keeps its named bucket from
    // THROTTLER_BUCKETS; overriding those here silently reduced every
    // browser session to the free-tier 1 req/s.
    if (!payload?.collectorId) {
      return super.handleRequest(requestProps);
    }

    const effectiveLimit = TIER_LIMITS[payload.tier ?? 'free'] ?? TIER_LIMITS['free'] ?? 1;

    return super.handleRequest({
      ...requestProps,
      limit: effectiveLimit,
      ttl: TIER_TTL_MS,
    });
  }
}
