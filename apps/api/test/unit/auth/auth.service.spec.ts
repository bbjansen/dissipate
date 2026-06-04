import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../../../src/app/modules/auth/auth.service';
import { LoginAttemptTracker } from '../../../src/app/modules/auth/login-attempt.tracker';
import { AccountLockedException } from '../../../src/app/modules/auth/account-locked.exception';

/**
 * Slim-orchestrator spec. Coverage focuses on the orchestration paths
 * `AuthService` retains after D §3.4 split — lockout + JTI rotation
 * details belong to the dedicated `LoginAttemptTracker.spec` and
 * `TokenService.spec` files.
 */

interface FakeRedisStore {
  store: Map<string, { value: string; ttl: number }>;
}

class FakeRedis implements FakeRedisStore {
  store = new Map<string, { value: string; ttl: number }>();

  async get(key: string): Promise<string | null> {
    return this.store.get(key)?.value ?? null;
  }
  // eslint-disable-next-line max-params -- mirrors ioredis signature (key, value, mode, ttl).
  async set(key: string, value: string, _mode?: string, ttl?: number): Promise<'OK'> {
    this.store.set(key, { value, ttl: ttl ?? -1 });
    return 'OK';
  }
  async del(key: string): Promise<number> {
    return this.store.delete(key) ? 1 : 0;
  }
  async ttl(key: string): Promise<number> {
    return this.store.get(key)?.ttl ?? -2;
  }
}

function build(
  overrides: Partial<{ account: any; verify: (id: string, pw: string) => Promise<boolean> }> = {}
) {
  const account = overrides.account ?? {
    id: 'acct-1',
    email: 'user@example.com',
    role: 'analyst',
    trust_score_band: 'B',
  };

  const accountRepository = {
    findByEmail: vi.fn(async (email: string) => (email === account.email ? account : null)),
    findById: vi.fn(async (id: string) => (id === account.id ? account : null)),
    verifyPassword: overrides.verify ? vi.fn(overrides.verify) : vi.fn(async () => true),
  };

  const redis = new FakeRedis();
  const attemptTracker = new LoginAttemptTracker(redis as never);

  const tokenPairIssuer = {
    issue: vi.fn(async () => ({
      access_token: 'access',
      refresh_token: 'refresh',
      access_expires_in: 900,
      refresh_expires_in: 604800,
    })),
  };

  const jwtService = {
    verify: vi.fn(() => ({ sub: account.id, jti: 'jti-1' })),
  };

  const tokenService = {
    validateRefreshJti: vi.fn(async () => account.id),
    rotateRefresh: vi.fn(async () => undefined),
    revokeAccess: vi.fn(async () => undefined),
    isRevoked: vi.fn(async () => false),
  };

  return {
    service: new AuthService(
      accountRepository as never,
      attemptTracker,
      tokenPairIssuer as never,
      jwtService as never,
      tokenService as never
    ),
    accountRepository,
    attemptTracker,
    tokenPairIssuer,
    jwtService,
    tokenService,
    redis,
    account,
  };
}

describe('AuthService (slim orchestrator)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unknown emails without touching the lockout counter', async () => {
    const { service } = build();
    await expect(service.login('nope@example.com', 'pw')).rejects.toThrow(UnauthorizedException);
    expect(await service.getFailedAttempts('acct-1')).toBe(0);
  });

  it('issues tokens on successful login and clears the failure counter', async () => {
    const { service, tokenPairIssuer, redis } = build();
    await redis.set('login:lockout:acct-1', '3', 'EX', 900);
    const tokens = await service.login('user@example.com', 'pw');
    expect(tokens.access_token).toBe('access');
    expect(tokens.refresh_token).toBe('refresh');
    expect(tokenPairIssuer.issue).toHaveBeenCalledTimes(1);
    expect(await service.getFailedAttempts('acct-1')).toBe(0);
  });

  it('increments the failure counter on bad password', async () => {
    const { service } = build({ verify: async () => false });
    await expect(service.login('user@example.com', 'bad')).rejects.toThrow(UnauthorizedException);
    expect(await service.getFailedAttempts('acct-1')).toBe(1);
    await expect(service.login('user@example.com', 'bad')).rejects.toThrow(UnauthorizedException);
    expect(await service.getFailedAttempts('acct-1')).toBe(2);
  });

  it('locks the account after 5 failed attempts and returns HTTP 423', async () => {
    const { service, accountRepository } = build({ verify: async () => false });
    for (let i = 0; i < 5; i++) {
      await expect(service.login('user@example.com', 'bad')).rejects.toThrow(UnauthorizedException);
    }
    // 6th attempt with the correct password is still locked out.
    accountRepository.verifyPassword.mockResolvedValueOnce(true);
    let captured: HttpException | undefined;
    try {
      await service.login('user@example.com', 'right');
    } catch (err) {
      captured = err as HttpException;
    }
    expect(captured).toBeInstanceOf(AccountLockedException);
    expect(captured?.getStatus()).toBe(423);
  });

  it('refresh throws when the refresh token is empty', async () => {
    const { service } = build();
    await expect(service.refresh('')).rejects.toThrow(/Missing/);
  });

  it('refresh throws when validateRefreshJti returns null', async () => {
    const { service, tokenService } = build();
    tokenService.validateRefreshJti.mockResolvedValue(null as never);
    await expect(service.refresh('jwt')).rejects.toThrow(/revoked or expired/);
  });

  it('refresh issues new tokens for a valid refresh', async () => {
    const { service, tokenPairIssuer, tokenService } = build();
    const result = await service.refresh('jwt');
    expect(tokenService.rotateRefresh).toHaveBeenCalledWith('jti-1');
    expect(tokenPairIssuer.issue).toHaveBeenCalledTimes(1);
    expect(result.access_token).toBe('access');
  });

  it('logout revokes the access JTI through TokenService', async () => {
    const { service, tokenService } = build();
    await service.logout('jti-9');
    expect(tokenService.revokeAccess).toHaveBeenCalledWith('jti-9');
  });

  it('isRevoked forwards to TokenService.isRevoked', async () => {
    const { service, tokenService } = build();
    tokenService.isRevoked.mockResolvedValue(true);
    expect(await service.isRevoked('jti-9')).toBe(true);
  });
});
