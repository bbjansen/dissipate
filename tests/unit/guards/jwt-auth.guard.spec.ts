// tests/unit/guards/jwt-auth.guard.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from '../../../libs/common/guards/jwt-auth.guard';

const mockRevocation = { isRevoked: vi.fn() };

function makeContext(user: Record<string, unknown> | null) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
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
    // Stub parent AuthGuard canActivate to resolve immediately with the user already set
    vi.spyOn(Object.getPrototypeOf(Object.getPrototypeOf(guard)), 'canActivate')
      .mockImplementation(async (ctx: ExecutionContext) => {
        // user is already set on request by makeContext
        return ctx.switchToHttp().getRequest().user !== null;
      });
  });

  it('returns true when token is valid and not revoked', async () => {
    mockRevocation.isRevoked.mockResolvedValue(false);
    const ctx = makeContext({ sub: 'user-1', role: 'analyst', jti: 'jti-abc' });
    const result = await guard.canActivate(ctx);
    expect(result).toBe(true);
    expect(mockRevocation.isRevoked).toHaveBeenCalledWith('jti-abc');
  });

  it('throws UnauthorizedException when JTI is revoked', async () => {
    mockRevocation.isRevoked.mockResolvedValue(true);
    const ctx = makeContext({ sub: 'user-2', role: 'analyst', jti: 'jti-revoked' });
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    expect(mockRevocation.isRevoked).toHaveBeenCalledWith('jti-revoked');
  });

  it('throws UnauthorizedException when no user is set (invalid token)', async () => {
    const ctx = makeContext(null);
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    expect(mockRevocation.isRevoked).not.toHaveBeenCalled();
  });
});
