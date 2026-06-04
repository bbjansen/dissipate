import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';
import { AccountLockedException } from './account-locked.exception.js';

/**
 * Brute-force defense parameters. The thresholds intentionally favour
 * usability over paranoia — five wrong passwords inside fifteen
 * minutes is unusual enough to warrant a temporary lockout, but mass
 * false-positives (e.g. coffee on keyboard) recover quickly.
 */
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_WINDOW_SECONDS = 15 * 60; // 15 minutes
const LOCKOUT_KEY_PREFIX = 'login:lockout:';

/**
 * Tracks failed-login counters in Redis and throws
 * {@link AccountLockedException} when an account exceeds the per-window
 * threshold. The lockout window slides — every additional failure
 * inside the window re-sets the TTL.
 */
@Injectable()
export class LoginAttemptTracker {
  constructor(@Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis) {}

  async getFailedAttempts(accountId: string): Promise<number> {
    const raw = await this.redis.get(this.lockoutKey(accountId));
    if (raw === null || raw === undefined) return 0;
    const parsed = parseInt(String(raw), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  async assertNotLocked(accountId: string): Promise<void> {
    const attempts = await this.getFailedAttempts(accountId);
    if (attempts >= MAX_LOGIN_ATTEMPTS) {
      const ttl = await this.getRemainingLockoutSeconds(accountId);
      throw new AccountLockedException(ttl);
    }
  }

  async recordFailedAttempt(accountId: string): Promise<void> {
    const key = this.lockoutKey(accountId);
    const current = await this.getFailedAttempts(accountId);
    const next = current + 1;
    // Re-set with the TTL on every failure so the lockout window slides.
    await this.redis.set(key, String(next), 'EX', LOCKOUT_WINDOW_SECONDS);
  }

  async clearFailedAttempts(accountId: string): Promise<void> {
    await this.redis.del(this.lockoutKey(accountId));
  }

  async getRemainingLockoutSeconds(accountId: string): Promise<number> {
    // Some Redis client implementations don't expose `ttl()`; guard with a
    // typeof check (E §6.5 null-handling pattern preserved).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- runtime typeof check defends against client variants without typed surface.
    if (typeof (this.redis as any).ttl === 'function') {
      const ttl = await this.redis.ttl(this.lockoutKey(accountId));
      if (typeof ttl === 'number' && ttl > 0) return ttl;
    }
    return LOCKOUT_WINDOW_SECONDS;
  }

  private lockoutKey(accountId: string): string {
    return `${LOCKOUT_KEY_PREFIX}${accountId}`;
  }
}
