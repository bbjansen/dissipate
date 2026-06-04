// tests/unit/guards/roles.guard.spec.ts
import { describe, it, expect, vi } from 'vitest';
import { RolesGuard } from '@dissipate/common/guards/roles.guard';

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

  it('throws 403 when role not in allowed list', () => {
    const { guard, ctx } = makeCtx({ user: { role: 'analyst' } }, ['guardian', 'staff']);
    expect(() => guard.canActivate(ctx)).toThrowError();
    let err: any;
    try {
      guard.canActivate(ctx);
    } catch (e) {
      err = e;
    }
    expect(err?.status).toBe(403);
  });

  it('throws 401 when no auth context', () => {
    const { guard, ctx } = makeCtx({}, ['analyst']);
    expect(() => guard.canActivate(ctx)).toThrowError();
    let err: any;
    try {
      guard.canActivate(ctx);
    } catch (e) {
      err = e;
    }
    expect(err?.status).toBe(401);
  });

  it('resolves enterprise role from enterprisePayload', () => {
    const { guard, ctx } = makeCtx({ enterprisePayload: { subscriberId: 's1' } }, ['enterprise']);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('resolves collector role from collectorPayload', () => {
    const { guard, ctx } = makeCtx({ collectorPayload: { collectorId: 'c1' } }, ['collector']);
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
