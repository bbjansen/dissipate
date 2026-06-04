import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LoginAttemptTracker,
  MAX_LOGIN_ATTEMPTS,
  LOCKOUT_WINDOW_SECONDS,
} from '../../../src/app/modules/auth/login-attempt.tracker';
import { AccountLockedException } from '../../../src/app/modules/auth/account-locked.exception';

function buildRedis(overrides: Partial<{ get: any; set: any; del: any; ttl: any }>) {
  return {
    get: vi.fn(overrides.get ?? (async () => null)),
    set: vi.fn(overrides.set ?? (async () => 'OK')),
    del: vi.fn(overrides.del ?? (async () => 1)),
    ttl: vi.fn(overrides.ttl ?? (async () => -1)),
  };
}

describe('LoginAttemptTracker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getFailedAttempts returns 0 when no key is set', async () => {
    const tracker = new LoginAttemptTracker(buildRedis({}) as never);
    expect(await tracker.getFailedAttempts('u-1')).toBe(0);
  });

  it('getFailedAttempts returns the parsed count when a key is set', async () => {
    const tracker = new LoginAttemptTracker(buildRedis({ get: async () => '3' }) as never);
    expect(await tracker.getFailedAttempts('u-1')).toBe(3);
  });

  it('getFailedAttempts treats unparsable values as 0', async () => {
    const tracker = new LoginAttemptTracker(buildRedis({ get: async () => 'oops' }) as never);
    expect(await tracker.getFailedAttempts('u-1')).toBe(0);
  });

  it('assertNotLocked passes when attempts < max', async () => {
    const tracker = new LoginAttemptTracker(buildRedis({ get: async () => '2' }) as never);
    await expect(tracker.assertNotLocked('u-1')).resolves.toBeUndefined();
  });

  it('assertNotLocked throws AccountLockedException when at or above max', async () => {
    const tracker = new LoginAttemptTracker(
      buildRedis({
        get: async () => String(MAX_LOGIN_ATTEMPTS),
        ttl: async () => 300,
      }) as never
    );
    await expect(tracker.assertNotLocked('u-1')).rejects.toBeInstanceOf(AccountLockedException);
  });

  it('recordFailedAttempt increments and re-sets TTL', async () => {
    const redis = buildRedis({ get: async () => '1' });
    const tracker = new LoginAttemptTracker(redis as never);
    await tracker.recordFailedAttempt('u-1');
    expect(redis.set).toHaveBeenCalledWith('login:lockout:u-1', '2', 'EX', LOCKOUT_WINDOW_SECONDS);
  });

  it('clearFailedAttempts deletes the key', async () => {
    const redis = buildRedis({});
    const tracker = new LoginAttemptTracker(redis as never);
    await tracker.clearFailedAttempts('u-1');
    expect(redis.del).toHaveBeenCalledWith('login:lockout:u-1');
  });

  it('getRemainingLockoutSeconds falls back to window length when ttl is unavailable', async () => {
    const redis = buildRedis({ ttl: async () => -2 });
    const tracker = new LoginAttemptTracker(redis as never);
    expect(await tracker.getRemainingLockoutSeconds('u-1')).toBe(LOCKOUT_WINDOW_SECONDS);
  });

  it('getRemainingLockoutSeconds returns the live TTL when positive', async () => {
    const redis = buildRedis({ ttl: async () => 600 });
    const tracker = new LoginAttemptTracker(redis as never);
    expect(await tracker.getRemainingLockoutSeconds('u-1')).toBe(600);
  });
});
