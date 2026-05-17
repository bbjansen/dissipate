// tests/unit/guards/roles.guard.spec.ts
import { describe, it, expect, vi } from 'vitest';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../../../libs/common/guards/roles.guard';
import { ROLES_KEY } from '../../../libs/common/decorators/roles.decorator';

function makeCtx(requestOverrides: Record<string, unknown>, requiredRoles: string[]) {
  const reflector = { getAllAndOverride: vi.fn().mockReturnValue(requiredRoles) } as any;
  const guard = new RolesGuard(reflector);
  const ctx = {
    switchToHttp: () => ({ getRequest: () => ({ ...requestOverrides }) }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as any;
  return { guard, ctx };
}

describe('RolesGuard', () => {
  it('returns true when no roles required', () => {
    const { guard, ctx } = makeCtx({}, []);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('returns true when JWT role matches', () => {
    const { guard, ctx } = makeCtx({ user: { role: 'analyst' } }, ['analyst', 'guardian']);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws ForbiddenException when role not in allowed list', () => {
    const { guard, ctx } = makeCtx({ user: { role: 'analyst' } }, ['guardian', 'staff']);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('throws UnauthorizedException when no auth context', () => {
    const { guard, ctx } = makeCtx({}, ['analyst']);
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('resolves enterprise role from enterprisePayload', () => {
    const { guard, ctx } = makeCtx(
      { enterprisePayload: { subscriberId: 's1' } },
      ['enterprise'],
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('resolves collector role from collectorPayload', () => {
    const { guard, ctx } = makeCtx(
      { collectorPayload: { collectorId: 'c1' } },
      ['collector'],
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
