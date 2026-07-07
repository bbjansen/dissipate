import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThrottlerGuard, type ThrottlerRequest } from '@nestjs/throttler';
import { TierAwareThrottlerGuard } from './tier-aware-throttler.guard';

function makeProps(req: Record<string, unknown>): ThrottlerRequest {
  return {
    context: {
      switchToHttp: () => ({ getRequest: () => req }),
    },
    limit: 60,
    ttl: 60_000,
    throttler: { name: 'default', limit: 60, ttl: 60_000 },
    blockDuration: 0,
    getTracker: undefined,
    generateKey: undefined,
  } as unknown as ThrottlerRequest;
}

function makeGuard(): TierAwareThrottlerGuard {
  // handleRequest/getTracker never touch the injected services in these paths;
  // the super call is stubbed below.
  return new TierAwareThrottlerGuard({ throttlers: [] } as never, {} as never, {} as never);
}

describe('TierAwareThrottlerGuard', () => {
  let superSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    superSpy = vi
      .spyOn(ThrottlerGuard.prototype as never, 'handleRequest')
      .mockResolvedValue(true as never);
  });

  afterEach(() => {
    superSpy.mockRestore();
  });

  it('leaves the named bucket limits untouched for non-collector requests', async () => {
    const guard = makeGuard();
    const props = makeProps({ ip: '127.0.0.1' });

    await guard['handleRequest'](props);

    expect(superSpy).toHaveBeenCalledTimes(1);
    const forwarded = superSpy.mock.calls[0]![0] as ThrottlerRequest;
    expect(forwarded.limit).toBe(60);
    expect(forwarded.ttl).toBe(60_000);
  });

  it('overrides limit and ttl by subscription tier for collector requests', async () => {
    const guard = makeGuard();
    const props = makeProps({
      collectorPayload: { collectorId: 'c-1', tier: 'pro' },
    });

    await guard['handleRequest'](props);

    const forwarded = superSpy.mock.calls[0]![0] as ThrottlerRequest;
    expect(forwarded.limit).toBe(10);
    expect(forwarded.ttl).toBe(1_000);
  });

  it('falls back to the free tier for collectors with an unknown tier', async () => {
    const guard = makeGuard();
    const props = makeProps({
      collectorPayload: { collectorId: 'c-1', tier: 'unverified' },
    });

    await guard['handleRequest'](props);

    const forwarded = superSpy.mock.calls[0]![0] as ThrottlerRequest;
    expect(forwarded.limit).toBe(1);
    expect(forwarded.ttl).toBe(1_000);
  });

  it('tracks collectors by collector id and everyone else by ip', async () => {
    const guard = makeGuard();

    await expect(
      guard['getTracker']({ collectorPayload: { collectorId: 'c-9', tier: 'pro' } })
    ).resolves.toBe('throttle:collector:c-9');
    await expect(guard['getTracker']({ ip: '10.0.0.5' })).resolves.toBe('throttle:ip:10.0.0.5');
  });
});
