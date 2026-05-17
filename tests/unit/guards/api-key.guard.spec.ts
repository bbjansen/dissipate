// tests/unit/guards/api-key.guard.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { ApiKeyGuard } from '../../../libs/common/guards/api-key.guard';

const mockRepo = { findByHash: vi.fn(), bindDevice: vi.fn(), recordFingerprintMismatch: vi.fn() };
const mockRedis = { get: vi.fn(), set: vi.fn() };
const mockLogger = { warn: vi.fn(), error: vi.fn() };

function makeContext(headers: Record<string, string>): ExecutionContext {
  const request = { headers };
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as any;
}

describe('ApiKeyGuard', () => {
  let guard: ApiKeyGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    guard = new ApiKeyGuard(mockRepo as any, mockRedis as any, mockLogger as any);
  });

  it('throws when no key provided', async () => {
    await expect(guard.canActivate(makeContext({}))).rejects.toThrow(UnauthorizedException);
  });

  it('throws when key lacks dsp_col_ prefix', async () => {
    await expect(
      guard.canActivate(makeContext({ 'x-api-key': 'dsp_ent_wrongprefix' })),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockRedis.get).not.toHaveBeenCalled(); // fail-fast before any lookup
  });

  it('returns true and attaches payload from Redis cache', async () => {
    const key = 'dsp_col_testkey123';
    const payload = { collectorId: 'c1', tier: 'pro', deviceFingerprint: null, rateLimit: {} };
    mockRedis.get.mockResolvedValue(payload);
    const ctx = makeContext({ 'x-api-key': key });
    const req = ctx.switchToHttp().getRequest();
    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(req.collectorPayload).toEqual(payload);
    expect(mockRepo.findByHash).not.toHaveBeenCalled();
  });

  it('throws for revoked key (null cached)', async () => {
    mockRedis.get.mockResolvedValue(null); // simulate negative cache
    // Negative cache means null is stored — but get returns undefined on miss
    // Guard must treat null from DB (not found) as rejected
    mockRepo.findByHash.mockResolvedValue(null);
    await expect(
      guard.canActivate(makeContext({ 'x-api-key': 'dsp_col_revokedkey' })),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockRedis.set).toHaveBeenCalledWith(expect.any(String), null, 60);
  });

  it('caches valid key for 300s and attaches payload', async () => {
    const key = 'dsp_col_validkey123';
    mockRedis.get.mockResolvedValue(undefined); // cache miss
    mockRepo.findByHash.mockResolvedValue({
      collectorId: 'c2', tier: 'free', deviceFingerprint: null, revokedAt: null,
    });
    const ctx = makeContext({ 'x-api-key': key });
    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(mockRedis.set).toHaveBeenCalledWith(expect.any(String), expect.any(Object), 300);
  });

  it('accepts key from Authorization: Bearer header', async () => {
    const key = 'dsp_col_bearerkey1';
    const payload = { collectorId: 'c3', tier: 'analyst', deviceFingerprint: null, rateLimit: {} };
    mockRedis.get.mockResolvedValue(payload);
    const ctx = makeContext({ authorization: `Bearer ${key}` });
    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
  });
});
