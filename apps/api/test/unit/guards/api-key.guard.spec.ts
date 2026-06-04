// tests/unit/guards/api-key.guard.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ApiKeyGuard } from '@dissipate/common/guards/api-key.guard';

const mockRepo = { findByHash: vi.fn(), bindDevice: vi.fn(), recordFingerprintMismatch: vi.fn() };
const mockRedis = { get: vi.fn(), set: vi.fn() };
const mockLogger = { warn: vi.fn(), error: vi.fn() };

function makeContext(headers: Record<string, string>) {
  const request = { headers };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as any;
}

describe('ApiKeyGuard', () => {
  let guard: ApiKeyGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    guard = new ApiKeyGuard(mockRepo as any, mockRedis as any, mockLogger as any);
  });

  it('throws 401 when no key provided', async () => {
    await expect(guard.canActivate(makeContext({}))).rejects.toMatchObject({ status: 401 });
  });

  it('throws 401 when key lacks dsp_col_ prefix', async () => {
    await expect(
      guard.canActivate(makeContext({ 'x-api-key': 'dsp_ent_wrongprefix' }))
    ).rejects.toMatchObject({ status: 401 });
    expect(mockRedis.get).not.toHaveBeenCalled();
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

  it('throws 401 for revoked key (null cached)', async () => {
    mockRedis.get.mockResolvedValue(null);
    await expect(
      guard.canActivate(makeContext({ 'x-api-key': 'dsp_col_revokedkey' }))
    ).rejects.toMatchObject({ status: 401 });
    expect(mockRepo.findByHash).not.toHaveBeenCalled();
  });

  it('caches valid key for 300s and attaches payload', async () => {
    mockRedis.get.mockResolvedValue(undefined);
    mockRepo.findByHash.mockResolvedValue({
      collectorId: 'c2',
      tier: 'free',
      deviceFingerprint: null,
      revokedAt: null,
    });
    const ctx = makeContext({ 'x-api-key': 'dsp_col_validkey123' });
    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(mockRedis.set).toHaveBeenCalledWith(expect.any(String), expect.any(Object), 300);
  });

  it('accepts key from Authorization: Bearer header', async () => {
    const payload = { collectorId: 'c3', tier: 'analyst', deviceFingerprint: null, rateLimit: {} };
    mockRedis.get.mockResolvedValue(payload);
    const ctx = makeContext({ authorization: 'Bearer dsp_col_bearerkey1' });
    expect(await guard.canActivate(ctx)).toBe(true);
  });
});
