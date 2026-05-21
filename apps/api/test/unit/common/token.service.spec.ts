import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

// Mock @nestjs/jwt before importing TokenService
vi.mock('@nestjs/jwt', () => ({
  JwtService: vi.fn(),
}));

// Mock @nestjs/common decorators to no-ops
vi.mock('@nestjs/common', () => ({
  Inject: () => () => {},
  Injectable: () => (target: any) => target,
}));

// Mock uuid
vi.mock('uuid', () => ({
  v4: vi.fn().mockReturnValue('test-uuid'),
}));

let TokenService: any;

describe('TokenService', () => {
  let tokenService: InstanceType<typeof TokenService>;
  let jwtService: any;
  let redis: any;

  beforeAll(async () => {
    const mod = await import('../../../../../libs/common/services/token.service');
    TokenService = mod.TokenService;
  });

  beforeEach(() => {
    jwtService = {
      sign: vi.fn().mockReturnValue('mock-token'),
      verify: vi.fn(),
    };

    redis = {
      set: vi.fn().mockResolvedValue('OK'),
      get: vi.fn().mockResolvedValue(null),
      del: vi.fn().mockResolvedValue(1),
    };

    tokenService = new TokenService(jwtService, redis);
  });

  describe('issueTokenPair', () => {
    it('returns access and refresh tokens', async () => {
      const result = await tokenService.issueTokenPair({
        sub: 'user-123',
        role: 'community',
        trust_score_band: 'C',
        extraClaims: { x_handle: '@test', collector_tier: 0 },
      });

      expect(result).toHaveProperty('access_token', 'mock-token');
      expect(result).toHaveProperty('refresh_token', 'mock-token');
      expect(jwtService.sign).toHaveBeenCalledTimes(2);
    });

    it('stores refresh JTI in Redis with 7-day TTL', async () => {
      await tokenService.issueTokenPair({
        sub: 'user-123',
        role: 'analyst',
        trust_score_band: 'B',
      });

      expect(redis.set).toHaveBeenCalledWith(
        expect.stringMatching(/^refresh:/),
        'user-123',
        'EX',
        604800,
      );
    });
  });

  describe('revokeAccess', () => {
    it('sets revoked key in Redis', async () => {
      await tokenService.revokeAccess('jti-abc');
      expect(redis.set).toHaveBeenCalledWith('revoked:jti-abc', '1', 'EX', 900);
    });
  });

  describe('isRevoked', () => {
    it('returns true when JTI is revoked', async () => {
      redis.get.mockResolvedValue('1');
      expect(await tokenService.isRevoked('jti-abc')).toBe(true);
    });

    it('returns false when JTI is not revoked', async () => {
      expect(await tokenService.isRevoked('jti-abc')).toBe(false);
    });
  });

  describe('validateRefreshJti', () => {
    it('returns stored user ID when JTI exists', async () => {
      redis.get.mockResolvedValue('user-123');
      expect(await tokenService.validateRefreshJti('jti-abc')).toBe('user-123');
    });

    it('returns null when JTI does not exist', async () => {
      expect(await tokenService.validateRefreshJti('jti-abc')).toBeNull();
    });
  });

  describe('rotateRefresh', () => {
    it('deletes old JTI from Redis', async () => {
      await tokenService.rotateRefresh('old-jti');
      expect(redis.del).toHaveBeenCalledWith('refresh:old-jti');
    });
  });
});
