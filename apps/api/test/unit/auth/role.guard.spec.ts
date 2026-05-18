import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleGuard } from '../../../src/app/modules/auth/guards/role.guard';

function createMockContext(role: string): any {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: { sub: 'u1', role, trust_score_band: 'B', jti: 'j1' } }),
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  };
}

describe('RoleGuard', () => {
  let guard: RoleGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RoleGuard(reflector);
  });

  it('allows when no roles are set on the handler', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const ctx = createMockContext('analyst');

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows when user role is in the allowed list', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['analyst', 'staff']);
    const ctx = createMockContext('analyst');

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws ForbiddenException when user role is not allowed', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['staff']);
    const ctx = createMockContext('public');

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('allows staff access to staff-only endpoints', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['staff']);
    const ctx = createMockContext('staff');

    expect(guard.canActivate(ctx)).toBe(true);
  });
});
