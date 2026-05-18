// tests/unit/guards/jwt-auth.guard.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../../libs/common/guards/jwt-auth.guard';

const mockRevocation = { isRevoked: vi.fn() };

function makeContext(user: Record<string, unknown> | null) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getType: () => 'http',
    getHandler: () => ({}),
    getClass: () => ({}),
  } as any;
}

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    guard = new JwtAuthGuard(mockRevocation as any);
    vi.spyOn(Object.getPrototypeOf(Object.getPrototypeOf(guard)), 'canActivate')
      .mockImplementation(async (...args: unknown[]) => {
        const ctx = args[0] as ExecutionContext;
        return ctx.switchToHttp().getRequest().user !== null;
      });
  });

  it('returns true when token is valid and not revoked', async () => {
    mockRevocation.isRevoked.mockResolvedValue(false);
    const ctx = makeContext({ sub: 'user-1', role: 'analyst', jti: 'jti-abc' });
    expect(await guard.canActivate(ctx)).toBe(true);
    expect(mockRevocation.isRevoked).toHaveBeenCalledWith('jti-abc');
  });

  it('throws 401 when JTI is revoked', async () => {
    mockRevocation.isRevoked.mockResolvedValue(true);
    const ctx = makeContext({ sub: 'user-2', role: 'analyst', jti: 'jti-revoked' });
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ status: 401 });
    expect(mockRevocation.isRevoked).toHaveBeenCalledWith('jti-revoked');
  });

  it('throws 401 when no user is set (invalid token)', async () => {
    const ctx = makeContext(null);
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ status: 401 });
    expect(mockRevocation.isRevoked).not.toHaveBeenCalled();
  });
});
