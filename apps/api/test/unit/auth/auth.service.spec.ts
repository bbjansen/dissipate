import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HttpException, UnauthorizedException } from '@nestjs/common';
import {
  AuthService,
  MAX_LOGIN_ATTEMPTS,
} from '../../../src/app/modules/auth/auth.service';

/**
 * Minimal in-memory ioredis facade. We only implement the calls the
 * AuthService actually makes so the test doesn't accidentally pass against
 * a fuller mock that hides regressions.
 *
 * Signature follows ioredis: `set(key, value, 'EX', ttlSeconds)`.
 */
class FakeRedis {
  store = new Map<string, { value: string; ttl: number }>();

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    return entry ? entry.value : null;
  }

  async set(key: string, value: string, _mode?: string, ttl?: number): Promise<'OK'> {
    this.store.set(key, { value, ttl: ttl ?? -1 });
    return 'OK';
  }

  async del(key: string): Promise<number> {
    return this.store.delete(key) ? 1 : 0;
  }

  async ttl(key: string): Promise<number> {
    const entry = this.store.get(key);
    return entry ? entry.ttl : -2;
  }
}

function makeJwt() {
  return {
    sign: vi.fn().mockReturnValue('signed-token'),
    verify: vi.fn(),
  };
}

/**
 * Token-service mock. AuthService delegates issuance/revocation/rotation to
 * TokenService; this stub mirrors the small surface it actually consumes.
 *
 * `validateRefreshJti` returns the in-memory sub for a known JTI so the
 * happy-path refresh test can succeed; the lockout tests use `del` on the
 * fake redis directly to clear state.
 */
function makeTokenService(redis: FakeRedis) {
  return {
    issueTokenPair: vi.fn(async (input: any) => ({
      access_token: 'signed-token',
      refresh_token: 'signed-token',
    })),
    revokeAccess: vi.fn(async (jti: string) => {
      await redis.set(`revoked:${jti}`, '1', 'EX', 900);
    }),
    isRevoked: vi.fn(async (jti: string) => (await redis.get(`revoked:${jti}`)) !== null),
    validateRefreshJti: vi.fn(async (jti: string) => redis.get(`refresh:${jti}`)),
    rotateRefresh: vi.fn(async (jti: string) => {
      await redis.del(`refresh:${jti}`);
    }),
  };
}

function makeAccountRepo(overrides: Partial<{
  account: any;
  verify: (id: string, password: string) => Promise<boolean>;
}> = {}) {
  const account = overrides.account ?? {
    id: 'acct-1',
    email: 'user@example.com',
    role: 'analyst',
    trust_score_band: 'B',
  };
  return {
    findByEmail: vi.fn(async (email: string) =>
      email === account.email ? account : null,
    ),
    findById: vi.fn(async (id: string) => (id === account.id ? account : null)),
    verifyPassword: overrides.verify
      ? vi.fn(overrides.verify)
      : vi.fn(async () => true),
  };
}

describe('AuthService', () => {
  let jwt: ReturnType<typeof makeJwt>;
  let redis: FakeRedis;
  let tokenService: ReturnType<typeof makeTokenService>;

  beforeEach(() => {
    jwt = makeJwt();
    redis = new FakeRedis();
    tokenService = makeTokenService(redis);
  });

  it('rejects unknown emails with UnauthorizedException', async () => {
    const repo = makeAccountRepo();
    const service = new AuthService(jwt as any, tokenService as any, repo as any, redis as any);
    await expect(
      service.login('nope@example.com', 'whatever'),
    ).rejects.toThrow(UnauthorizedException);
    // No counter touched for unknown accounts — we don't want to leak account existence.
    const count = await service.getFailedAttempts('acct-1');
    expect(count).toBe(0);
  });

  it('issues tokens on successful login and resets failure counter', async () => {
    const repo = makeAccountRepo();
    const service = new AuthService(jwt as any, tokenService as any, repo as any, redis as any);
    // Pre-load a stale failure count to prove it gets cleared on success.
    await redis.set('login:lockout:acct-1', '3', 'EX', 900);

    const tokens = await service.login('user@example.com', 'pw');
    expect(tokens.access_token).toBe('signed-token');
    expect(tokens.refresh_token).toBe('signed-token');
    expect(tokenService.issueTokenPair).toHaveBeenCalledTimes(1);
    expect(await service.getFailedAttempts('acct-1')).toBe(0);
  });

  it('increments failure counter on bad password', async () => {
    const repo = makeAccountRepo({ verify: async () => false });
    const service = new AuthService(jwt as any, tokenService as any, repo as any, redis as any);

    await expect(service.login('user@example.com', 'bad')).rejects.toThrow(
      UnauthorizedException,
    );
    expect(await service.getFailedAttempts('acct-1')).toBe(1);

    await expect(service.login('user@example.com', 'bad')).rejects.toThrow(
      UnauthorizedException,
    );
    expect(await service.getFailedAttempts('acct-1')).toBe(2);
  });

  it(`locks the account after ${MAX_LOGIN_ATTEMPTS} failed attempts and returns 423`, async () => {
    const repo = makeAccountRepo({ verify: async () => false });
    const service = new AuthService(jwt as any, tokenService as any, repo as any, redis as any);

    for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i++) {
      await expect(service.login('user@example.com', 'bad')).rejects.toThrow(
        UnauthorizedException,
      );
    }

    // 6th attempt — even with correct password — is locked out.
    repo.verifyPassword.mockResolvedValueOnce(true);
    let captured: HttpException | undefined;
    try {
      await service.login('user@example.com', 'right');
    } catch (err) {
      captured = err as HttpException;
    }
    expect(captured).toBeInstanceOf(HttpException);
    expect(captured?.getStatus()).toBe(423);
    const body = captured?.getResponse() as { retry_after_seconds: number };
    expect(body.retry_after_seconds).toBeGreaterThan(0);
  });

  it('refresh rejects when stored JTI is absent', async () => {
    const repo = makeAccountRepo();
    const service = new AuthService(jwt as any, tokenService as any, repo as any, redis as any);
    jwt.verify.mockReturnValue({ sub: 'acct-1', jti: 'jti-1' });
    await expect(service.refresh('token')).rejects.toThrow(UnauthorizedException);
  });

  it('refresh rotates JTI on success', async () => {
    const repo = makeAccountRepo();
    const service = new AuthService(jwt as any, tokenService as any, repo as any, redis as any);
    await redis.set('refresh:jti-1', 'acct-1', 'EX', 1000);
    jwt.verify.mockReturnValue({ sub: 'acct-1', jti: 'jti-1' });

    const tokens = await service.refresh('token');
    expect(tokens.access_token).toBe('signed-token');
    // Old JTI must be gone — replays must fail.
    expect(await redis.get('refresh:jti-1')).toBeNull();
    expect(tokenService.rotateRefresh).toHaveBeenCalledWith('jti-1');
  });

  it('refresh rejects empty token without calling verify', async () => {
    const repo = makeAccountRepo();
    const service = new AuthService(jwt as any, tokenService as any, repo as any, redis as any);
    await expect(service.refresh('')).rejects.toThrow(UnauthorizedException);
    expect(jwt.verify).not.toHaveBeenCalled();
  });
});
