# API & Authentication Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the three-guard authentication system, campaign management endpoints, and intelligence-sharing APIs for the Dissipate analyst layer.

**Architecture:** NestJS module within `apps/api`. ApiKeyGuard for extensions (Redis-cached), JwtAuthGuard for analysts, TaxiiAuthGuard for STIX consumers. Role-based access with `@Roles()` decorator.

**Tech Stack:** NestJS 10, Passport JWT, ioredis, Drizzle ORM, class-validator, Vitest, Supertest

---

## File Map

```
libs/common/
  guards/
    api-key.guard.ts           — Collector key guard (dsp_col_ prefix, Redis LRU)
    enterprise-api-key.guard.ts — Enterprise key guard (dsp_ent_ prefix, scope check)
    jwt-auth.guard.ts          — JWT access token guard (RS256, revocation check)
    roles.guard.ts             — Role-based access guard
    tier-aware-throttler.guard.ts — Per-tier rate limiter
  decorators/
    roles.decorator.ts         — @Roles() metadata decorator
  filters/
    http-exception.filter.ts   — GlobalExceptionFilter → RFC 9457 Problem Details
  interceptors/
    response.interceptor.ts    — Wraps 2xx in { data } or { data, meta } envelope

apps/api/src/app/modules/
  auth/
    auth.module.ts
    auth.controller.ts         — login, refresh, logout
    auth.service.ts            — token issuance, bcrypt compare, refresh rotation
    strategies/
      jwt.strategy.ts          — PassportStrategy RS256 access token
      jwt-refresh.strategy.ts  — PassportStrategy RS256 refresh cookie
  dashboard/
    dashboard.module.ts
    campaign/
      campaign.controller.ts   — list, detail, open, confirm, dispute, retract, permalink
      campaign.service.ts      — DB reads + RabbitMQ publish
      dto/
        campaign-list-query.dto.ts
        campaign-detail-response.dto.ts
        campaign-confirm.dto.ts
        campaign-dispute.dto.ts
        campaign-retract.dto.ts
        campaign-action-response.dto.ts
    guardian/
      guardian.controller.ts   — vote, escalate, queue
      guardian-vote.service.ts — weighted vote formula
      dto/
        guardian-vote.dto.ts
        guardian-vote-response.dto.ts
        guardian-escalate.dto.ts
  enterprise/
    enterprise.module.ts
    stix/
      stix-exporter.service.ts — campaign → STIX 2.1 bundle
    taxii/
      taxii.controller.ts      — TAXII 2.1 endpoints
      taxii.service.ts         — incremental object queries
  privacy/
    privacy.module.ts
    privacy.controller.ts      — objection, score-info
    privacy.service.ts         — DSAR case creation, score suppression
  platform-config/
    platform-config.module.ts
    platform-config.controller.ts — GET /current, POST
    platform-config.service.ts

tests/unit/
  guards/api-key.guard.spec.ts
  guards/jwt-auth.guard.spec.ts
  guards/roles.guard.spec.ts
  stix/stix-exporter.service.spec.ts
  filters/http-exception.filter.spec.ts
tests/integration/
  auth.integration.spec.ts
  campaign.integration.spec.ts
  privacy.integration.spec.ts
  enterprise.integration.spec.ts
```

---

## Task 1: ApiKeyGuard + EnterpriseApiKeyGuard — Redis-cached guards with prefix enforcement

**Files:**

- Create: `libs/common/guards/api-key.guard.ts`
- Create: `libs/common/guards/enterprise-api-key.guard.ts`
- Create: `tests/unit/guards/api-key.guard.spec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/unit/guards/api-key.guard.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { ApiKeyGuard } from '../../../libs/common/guards/api-key.guard';

const mockRepo = { findByHash: vi.fn(), bindDevice: vi.fn(), recordFingerprintMismatch: vi.fn() };
const mockRedis = { get: vi.fn(), set: vi.fn() };
const mockLogger = { warn: vi.fn(), error: vi.fn() };

function makeContext(headers: Record<string, string>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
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
      guard.canActivate(makeContext({ 'x-api-key': 'dsp_ent_wrongprefix' }))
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
      guard.canActivate(makeContext({ 'x-api-key': 'dsp_col_revokedkey' }))
    ).rejects.toThrow(UnauthorizedException);
    expect(mockRedis.set).toHaveBeenCalledWith(expect.any(String), null, 60);
  });

  it('caches valid key for 300s and attaches payload', async () => {
    const key = 'dsp_col_validkey123';
    mockRedis.get.mockResolvedValue(undefined); // cache miss
    mockRepo.findByHash.mockResolvedValue({
      collectorId: 'c2',
      tier: 'free',
      deviceFingerprint: null,
      revokedAt: null,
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /path/to/project && npx vitest run tests/unit/guards/api-key.guard.spec.ts
```

Expected: FAIL — `Cannot find module '../../../libs/common/guards/api-key.guard'`

- [ ] **Step 3: Implement the guard**

```typescript
// libs/common/guards/api-key.guard.ts
import * as crypto from 'crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';

export interface CollectorApiKeyPayload {
  collectorId: string;
  tier: 'free' | 'pro' | 'analyst' | 'enterprise';
  deviceFingerprint: string | null;
  rateLimit: Record<string, unknown>;
}

const TIER_RATE_LIMITS: Record<string, Record<string, unknown>> = {
  free: { limit: 1, ttl: 1000 },
  pro: { limit: 10, ttl: 1000 },
  analyst: { limit: 50, ttl: 1000 },
  enterprise: { limit: 1000, ttl: 1000 },
};

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly apiKeyRepository: any,
    private readonly redis: any,
    private readonly logger: Logger
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<any>();
    const rawKey = this.extractKey(request);
    if (!rawKey) throw new UnauthorizedException('API key required');

    // Fail-fast: reject wrong namespace before any DB/cache lookup
    if (!rawKey.startsWith('dsp_col_')) {
      throw new UnauthorizedException('Invalid key namespace');
    }

    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const cacheKey = `apikey:${keyHash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached !== undefined) {
      if (cached === null) throw new UnauthorizedException('Invalid or revoked API key');
      this.attachPayload(request, cached as CollectorApiKeyPayload);
      return true;
    }

    const record = await this.apiKeyRepository.findByHash(keyHash);
    if (!record || record.revokedAt !== null) {
      await this.redis.set(cacheKey, null, 60); // negative cache: 60s
      throw new UnauthorizedException('Invalid or revoked API key');
    }

    const incomingFingerprint = request.headers?.['x-device-fingerprint'] as string | undefined;
    await this.enforceDeviceBinding(record, incomingFingerprint);

    const payload: CollectorApiKeyPayload = {
      collectorId: record.collectorId,
      tier: record.tier,
      deviceFingerprint: record.deviceFingerprint,
      rateLimit: TIER_RATE_LIMITS[record.tier] ?? TIER_RATE_LIMITS.free,
    };

    await this.redis.set(cacheKey, payload, 300); // positive cache: 300s
    this.attachPayload(request, payload);
    return true;
  }

  private extractKey(req: any): string | null {
    const auth = req.headers?.['authorization'] as string | undefined;
    if (auth?.startsWith('Bearer ')) return auth.slice(7);
    return (req.headers?.['x-api-key'] as string) ?? null;
  }

  private attachPayload(req: any, payload: CollectorApiKeyPayload): void {
    req.collectorPayload = payload;
  }

  private async enforceDeviceBinding(record: any, incomingFingerprint?: string): Promise<void> {
    if (!record.deviceFingerprint && incomingFingerprint) {
      await this.apiKeyRepository.bindDevice(record.id, incomingFingerprint);
      return;
    }
    if (record.deviceFingerprint && record.deviceFingerprint !== incomingFingerprint) {
      await this.apiKeyRepository.recordFingerprintMismatch(record.id, incomingFingerprint);
    }
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/unit/guards/api-key.guard.spec.ts
```

Expected: All 5 tests PASS

- [ ] **Step 5: Implement EnterpriseApiKeyGuard**

```typescript
// libs/common/guards/enterprise-api-key.guard.ts
import * as crypto from 'crypto';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';

export type EnterpriseScope = 'campaigns:read' | 'stix:read' | 'taxii:read' | 'indicators:read';

export interface EnterpriseApiKeyPayload {
  subscriberId: string;
  tier: 'enterprise';
  scopes: EnterpriseScope[];
  rateLimit: Record<string, unknown>;
  dataAgreementVersion: string;
}

const CURRENT_DATA_AGREEMENT_VERSION = '2026-01-01';

@Injectable()
export class EnterpriseApiKeyGuard implements CanActivate {
  constructor(
    private readonly enterpriseKeyRepository: any,
    private readonly redis: any,
    private readonly logger: Logger
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<any>();
    const rawKey = this.extractKey(request);
    if (!rawKey?.startsWith('dsp_ent_')) {
      throw new UnauthorizedException('Enterprise API key required (dsp_ent_ prefix)');
    }

    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const cacheKey = `entkey:${keyHash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached !== undefined) {
      if (cached === null) throw new UnauthorizedException('Invalid or revoked enterprise API key');
      this.attachPayload(request, cached as EnterpriseApiKeyPayload);
      return true;
    }

    const record = await this.enterpriseKeyRepository.findByHash(keyHash);
    if (!record || record.revokedAt !== null) {
      await this.redis.set(cacheKey, null, 60);
      throw new UnauthorizedException('Invalid or revoked enterprise API key');
    }

    if (record.dataAgreementVersion !== CURRENT_DATA_AGREEMENT_VERSION) {
      throw new ForbiddenException('Data processing agreement must be re-accepted');
    }

    const payload: EnterpriseApiKeyPayload = {
      subscriberId: record.subscriberId,
      tier: 'enterprise',
      scopes: record.scopes,
      rateLimit: { limit: 1000, ttl: 1000 },
      dataAgreementVersion: record.dataAgreementVersion,
    };

    await this.redis.set(cacheKey, payload, 300);
    this.attachPayload(request, payload);
    return true;
  }

  private extractKey(req: any): string | null {
    const auth = req.headers?.['authorization'] as string | undefined;
    if (auth?.startsWith('Bearer ')) return auth.slice(7);
    return (req.headers?.['x-api-key'] as string) ?? null;
  }

  private attachPayload(req: any, payload: EnterpriseApiKeyPayload): void {
    req.enterprisePayload = payload;
  }
}
```

- [ ] **Step 6: Commit**

```bash
git add libs/common/guards/api-key.guard.ts libs/common/guards/enterprise-api-key.guard.ts \
  tests/unit/guards/api-key.guard.spec.ts
git commit -m "feat(auth): add ApiKeyGuard and EnterpriseApiKeyGuard with Redis LRU and prefix enforcement"
```

---

## Task 2: JwtAuthGuard + JwtStrategy + RolesGuard + @Roles() decorator

**Files:**

- Create: `libs/common/guards/jwt-auth.guard.ts`
- Create: `libs/common/guards/roles.guard.ts`
- Create: `libs/common/decorators/roles.decorator.ts`
- Create: `apps/api/src/app/modules/auth/strategies/jwt.strategy.ts`
- Create: `apps/api/src/app/modules/auth/strategies/jwt-refresh.strategy.ts`
- Create: `tests/unit/guards/jwt-auth.guard.spec.ts`
- Create: `tests/unit/guards/roles.guard.spec.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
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
    vi.spyOn(Object.getPrototypeOf(Object.getPrototypeOf(guard)), 'canActivate').mockImplementation(
      async (ctx: ExecutionContext) => {
        // user is already set on request by makeContext
        return ctx.switchToHttp().getRequest().user !== null;
      }
    );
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
```

```typescript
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
    const { guard, ctx } = makeCtx({ enterprisePayload: { subscriberId: 's1' } }, ['enterprise']);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('resolves collector role from collectorPayload', () => {
    const { guard, ctx } = makeCtx({ collectorPayload: { collectorId: 'c1' } }, ['collector']);
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run tests/unit/guards/jwt-auth.guard.spec.ts tests/unit/guards/roles.guard.spec.ts
```

Expected: FAIL — module not found

- [ ] **Step 3: Implement the decorator and guards**

```typescript
// libs/common/decorators/roles.decorator.ts
import { SetMetadata } from '@nestjs/common';

export type DissipateRole = 'collector' | 'analyst' | 'guardian' | 'staff' | 'enterprise';
export const ROLES_KEY = 'roles';
export const Roles = (...roles: DissipateRole[]) => SetMetadata(ROLES_KEY, roles);
```

```typescript
// libs/common/guards/roles.guard.ts
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DissipateRole, ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<DissipateRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const role = this.resolveRole(request);
    if (!role) throw new UnauthorizedException('Not authenticated');
    if (!requiredRoles.includes(role)) {
      throw new ForbiddenException(`Role '${role}' is not permitted for this resource`);
    }
    return true;
  }

  private resolveRole(request: any): DissipateRole | null {
    if (request.user?.role) return request.user.role as DissipateRole;
    if (request.enterprisePayload) return 'enterprise';
    if (request.collectorPayload) return 'collector';
    return null;
  }
}
```

```typescript
// libs/common/guards/jwt-auth.guard.ts
import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { JwtAccessPayload } from '../../domain/auth/jwt-payload.interface';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly tokenRevocationService: any) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isValid = await super.canActivate(context);
    if (!isValid) return false;

    const request = context.switchToHttp().getRequest();
    const payload = request.user as JwtAccessPayload;
    const isRevoked = await this.tokenRevocationService.isRevoked(payload.jti);
    if (isRevoked) throw new UnauthorizedException('Token has been revoked');
    return true;
  }

  handleRequest<T = JwtAccessPayload>(err: Error, user: T): T {
    if (err || !user) throw err ?? new UnauthorizedException('Invalid token');
    return user;
  }
}
```

```typescript
// libs/domain/auth/jwt-payload.interface.ts
export type AnalystRole = 'analyst' | 'guardian' | 'staff';

export interface JwtAccessPayload {
  sub: string;
  role: AnalystRole;
  trust_score_band: 'A' | 'B' | 'C' | 'D';
  iat: number;
  exp: number;
  jti: string;
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
}
```

```typescript
// apps/api/src/app/modules/auth/strategies/jwt.strategy.ts
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtAccessPayload } from '../../../../../../libs/domain/auth/jwt-payload.interface';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      algorithms: ['RS256'],
      secretOrKey: configService.get<string>('JWT_PUBLIC_KEY'),
      issuer: 'https://api.dissipate.io',
      audience: 'https://dashboard.dissipate.io',
    });
  }

  validate(payload: JwtAccessPayload): JwtAccessPayload {
    return payload;
  }
}
```

```typescript
// apps/api/src/app/modules/auth/strategies/jwt-refresh.strategy.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { JwtRefreshPayload } from '../../../../../../libs/domain/auth/jwt-payload.interface';

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(
    configService: ConfigService,
    private readonly refreshTokenRepository: any
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([(req: any) => req.cookies?.refresh_token ?? null]),
      ignoreExpiration: false,
      algorithms: ['RS256'],
      secretOrKey: configService.get<string>('JWT_PUBLIC_KEY'),
      passReqToCallback: true,
    });
  }

  async validate(req: any, payload: JwtRefreshPayload): Promise<JwtRefreshPayload> {
    const record = await this.refreshTokenRepository.findByTokenId(payload.jti);
    if (!record || record.revokedAt !== null) {
      throw new UnauthorizedException('Refresh token revoked');
    }
    return payload;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run tests/unit/guards/jwt-auth.guard.spec.ts tests/unit/guards/roles.guard.spec.ts
```

Expected: All 3 JwtAuthGuard tests and all 6 RolesGuard tests PASS

- [ ] **Step 5: Commit**

```bash
git add libs/common/guards/jwt-auth.guard.ts libs/common/guards/roles.guard.ts \
  libs/common/decorators/roles.decorator.ts libs/domain/auth/jwt-payload.interface.ts \
  apps/api/src/app/modules/auth/strategies/jwt.strategy.ts \
  apps/api/src/app/modules/auth/strategies/jwt-refresh.strategy.ts \
  tests/unit/guards/jwt-auth.guard.spec.ts tests/unit/guards/roles.guard.spec.ts
git commit -m "feat(auth): add JwtAuthGuard, RolesGuard, @Roles decorator, and Passport strategies"
```

---

## Task 3: Campaign list + detail endpoints

**Files:**

- Create: `apps/api/src/app/modules/dashboard/campaign/dto/campaign-list-query.dto.ts`
- Create: `apps/api/src/app/modules/dashboard/campaign/dto/campaign-detail-response.dto.ts`
- Create: `apps/api/src/app/modules/dashboard/campaign/campaign.service.ts`
- Create: `apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts`
- Create: `tests/unit/campaign/campaign.service.spec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/unit/campaign/campaign.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { CampaignService } from '../../../apps/api/src/app/modules/dashboard/campaign/campaign.service';

const mockDb = {
  findCampaigns: vi.fn(),
  findCampaignById: vi.fn(),
};

describe('CampaignService', () => {
  let service: CampaignService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new CampaignService(mockDb as any);
  });

  it('returns paginated campaign list', async () => {
    mockDb.findCampaigns.mockResolvedValue({
      rows: [{ campaign_id: 'abc', name: 'Test', status: 'confirmed', confidence: 0.9 }],
      total: 1,
    });
    const result = await service.listCampaigns({ page: 1, page_size: 20 });
    expect(result.data).toHaveLength(1);
    expect(result.meta.total).toBe(1);
    expect(result.meta.page).toBe(1);
    expect(result.meta.page_size).toBe(20);
  });

  it('throws NotFoundException when campaign not found', async () => {
    mockDb.findCampaignById.mockResolvedValue(null);
    await expect(service.getCampaignById('nonexistent')).rejects.toThrow(NotFoundException);
  });

  it('returns campaign detail', async () => {
    const campaign = {
      campaign_id: 'abc',
      name: 'Test',
      status: 'confirmed',
      confidence: 0.9,
      confidence_breakdown: {},
      platforms: [],
      account_count: 100,
      observation_count: 500,
      first_seen: '2026-01-01',
      last_seen: '2026-05-01',
      narrative_summary: 'test',
      evidence_chain_summary: 'test',
      primary_narratives: [],
      primary_hashtags: [],
      coordination_types: [],
      mean_time_delta_s: 3,
      state_history: [],
      confirmed_at: null,
      confirmed_by: null,
      permalink: null,
      human_review_status: 'confirmed',
    };
    mockDb.findCampaignById.mockResolvedValue(campaign);
    const result = await service.getCampaignById('abc');
    expect(result.campaign_id).toBe('abc');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/unit/campaign/campaign.service.spec.ts
```

Expected: FAIL — module not found

- [ ] **Step 3: Implement DTOs, service, and controller**

```typescript
// apps/api/src/app/modules/dashboard/campaign/dto/campaign-list-query.dto.ts
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CampaignListQueryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() platform?: string;
  @IsOptional() @IsISO8601() created_after?: string;
  @IsOptional() @IsISO8601() created_before?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(1) @Type(() => Number) min_confidence?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) @Type(() => Number) page_size?: number;
  @IsOptional() @IsInt() @Min(1) @Type(() => Number) page?: number;
  @IsOptional() @IsEnum(['confidence', 'created_at', 'updated_at']) sort_by?: string;
  @IsOptional() @IsEnum(['asc', 'desc']) sort_dir?: string;
}
```

```typescript
// apps/api/src/app/modules/dashboard/campaign/campaign.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { CampaignListQueryDto } from './dto/campaign-list-query.dto';

@Injectable()
export class CampaignService {
  constructor(private readonly db: any) {}

  async listCampaigns(query: CampaignListQueryDto) {
    const page = query.page ?? 1;
    const page_size = query.page_size ?? 20;
    const { rows, total } = await this.db.findCampaigns({ ...query, page, page_size });
    return { data: rows, meta: { total, page, page_size } };
  }

  async getCampaignById(id: string) {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return campaign;
  }
}
```

```typescript
// apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts
import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../../../../libs/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../../../libs/common/guards/roles.guard';
import { Roles } from '../../../../../../libs/common/decorators/roles.decorator';
import { CampaignService } from './campaign.service';
import { CampaignListQueryDto } from './dto/campaign-list-query.dto';

@Controller({ path: 'campaigns', version: '1' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('analyst', 'guardian', 'staff')
export class CampaignController {
  constructor(private readonly campaignService: CampaignService) {}

  @Get()
  listCampaigns(@Query() query: CampaignListQueryDto) {
    return this.campaignService.listCampaigns(query);
  }

  @Get(':id')
  getCampaign(@Param('id') id: string) {
    return this.campaignService.getCampaignById(id);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/unit/campaign/campaign.service.spec.ts
```

Expected: All 3 tests PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/dashboard/campaign/ tests/unit/campaign/campaign.service.spec.ts
git commit -m "feat(campaign): add campaign list and detail endpoints with JWT guard"
```

---

## Task 4: Campaign state transition endpoints (open / confirm / dispute / retract)

**Files:**

- Create: `apps/api/src/app/modules/dashboard/campaign/dto/campaign-confirm.dto.ts`
- Create: `apps/api/src/app/modules/dashboard/campaign/dto/campaign-dispute.dto.ts`
- Create: `apps/api/src/app/modules/dashboard/campaign/dto/campaign-retract.dto.ts`
- Create: `apps/api/src/app/modules/dashboard/campaign/dto/campaign-action-response.dto.ts`
- Modify: `apps/api/src/app/modules/dashboard/campaign/campaign.service.ts`
- Modify: `apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts`
- Create: `tests/unit/campaign/campaign-transitions.spec.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/unit/campaign/campaign-transitions.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CampaignService } from '../../../apps/api/src/app/modules/dashboard/campaign/campaign.service';

const mockDb = {
  findCampaigns: vi.fn(),
  findCampaignById: vi.fn(),
  transitionCampaignState: vi.fn(),
};
const mockQueue = { publish: vi.fn() };

describe('CampaignService state transitions', () => {
  let service: CampaignService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new CampaignService(mockDb as any, mockQueue as any);
  });

  it('confirms a campaign under_review and publishes event', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.transitionCampaignState.mockResolvedValue({
      campaign_id: 'abc',
      new_status: 'confirmed',
      transitioned_at: '2026-05-17T00:00:00Z',
      transitioned_by: 'analyst@test.com',
      permalink: null,
    });
    const result = await service.confirmCampaign(
      'abc',
      { review_notes: 'Confirmed CIB activity.' },
      'analyst@test.com'
    );
    expect(result.new_status).toBe('confirmed');
    expect(mockQueue.publish).toHaveBeenCalledWith(
      'campaign.confirmed',
      expect.objectContaining({ campaign_id: 'abc' })
    );
  });

  it('throws ConflictException when confirming a campaign not in under_review', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'confirmed' });
    await expect(
      service.confirmCampaign('abc', { review_notes: 'test notes here' }, 'analyst@test.com')
    ).rejects.toThrow(ConflictException);
  });

  it('disputes a campaign and publishes event', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.transitionCampaignState.mockResolvedValue({
      campaign_id: 'abc',
      new_status: 'disputed',
      transitioned_at: '2026-05-17T00:00:00Z',
      transitioned_by: 'analyst@test.com',
      permalink: null,
    });
    const result = await service.disputeCampaign(
      'abc',
      { dispute_reason: 'Incorrect attribution clearly.' },
      'analyst@test.com'
    );
    expect(result.new_status).toBe('disputed');
    expect(mockQueue.publish).toHaveBeenCalledWith('campaign.disputed', expect.any(Object));
  });

  it('retracts a campaign (guardian role) and publishes event', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'confirmed' });
    mockDb.transitionCampaignState.mockResolvedValue({
      campaign_id: 'abc',
      new_status: 'retracted',
      transitioned_at: '2026-05-17T00:00:00Z',
      transitioned_by: 'guardian@test.com',
      permalink: null,
    });
    const result = await service.retractCampaign(
      'abc',
      { retraction_reason: 'Retracted after DSAR objection upheld completely.' },
      'guardian@test.com'
    );
    expect(result.new_status).toBe('retracted');
    expect(mockQueue.publish).toHaveBeenCalledWith('campaign.retracted', expect.any(Object));
  });

  it('opens a campaign in detected state → state becomes under_review', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', state: 'detected' });
    mockDb.transitionCampaignState.mockResolvedValue(undefined);
    // openCampaign resolves without returning a value (204 No Content)
    await expect(service.openCampaign('abc', 'analyst@test.com')).resolves.toBeUndefined();
    expect(mockDb.transitionCampaignState).toHaveBeenCalledWith(
      'abc',
      'under_review',
      {},
      'analyst@test.com'
    );
  });

  it('throws ConflictException when opening a campaign not in detected state', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', state: 'confirmed' });
    await expect(service.openCampaign('abc', 'analyst@test.com')).rejects.toThrow(
      ConflictException
    );
    expect(mockDb.transitionCampaignState).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/unit/campaign/campaign-transitions.spec.ts
```

Expected: FAIL — CampaignService constructor mismatch / methods not found

- [ ] **Step 3: Implement DTOs and extend service + controller**

```typescript
// apps/api/src/app/modules/dashboard/campaign/dto/campaign-confirm.dto.ts
import { IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CampaignConfirmDto {
  @IsString() @MinLength(10) @MaxLength(2000) review_notes: string;
  @IsOptional() @IsArray() @IsString({ each: true }) supporting_evidence_ids?: string[];
}
```

```typescript
// apps/api/src/app/modules/dashboard/campaign/dto/campaign-dispute.dto.ts
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CampaignDisputeDto {
  @IsString() @MinLength(10) @MaxLength(2000) dispute_reason: string;
  @IsOptional() @IsString() dsar_case_id?: string;
}
```

```typescript
// apps/api/src/app/modules/dashboard/campaign/dto/campaign-retract.dto.ts
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
export class CampaignRetractDto {
  @IsString() @MinLength(10) @MaxLength(2000) retraction_reason: string;
  @IsOptional() @IsUUID() superseded_by_campaign_id?: string;
  @IsOptional() @IsUUID() dsar_case_id?: string;
}
```

Update `campaign.service.ts` to accept `mockQueue` and add transition methods:

```typescript
// apps/api/src/app/modules/dashboard/campaign/campaign.service.ts
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CampaignListQueryDto } from './dto/campaign-list-query.dto';
import { CampaignConfirmDto } from './dto/campaign-confirm.dto';
import { CampaignDisputeDto } from './dto/campaign-dispute.dto';
import { CampaignRetractDto } from './dto/campaign-retract.dto';

const CONFIRMABLE = ['under_review'];
const DISPUTABLE = ['under_review', 'confirmed'];
const RETRACTABLE = ['under_review', 'confirmed', 'disputed'];

@Injectable()
export class CampaignService {
  constructor(
    private readonly db: any,
    private readonly queue?: any
  ) {}

  async listCampaigns(query: CampaignListQueryDto) {
    const page = query.page ?? 1;
    const page_size = query.page_size ?? 20;
    const { rows, total } = await this.db.findCampaigns({ ...query, page, page_size });
    return { data: rows, meta: { total, page, page_size } };
  }

  async getCampaignById(id: string) {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return campaign;
  }

  async confirmCampaign(id: string, dto: CampaignConfirmDto, analystId: string) {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!CONFIRMABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot confirm campaign in status '${campaign.status}'`);
    }
    const result = await this.db.transitionCampaignState(id, 'confirmed', dto, analystId);
    await this.queue?.publish('campaign.confirmed', {
      campaign_id: id,
      transitioned_by: analystId,
    });
    return result;
  }

  async disputeCampaign(id: string, dto: CampaignDisputeDto, analystId: string) {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!DISPUTABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot dispute campaign in status '${campaign.status}'`);
    }
    const result = await this.db.transitionCampaignState(id, 'disputed', dto, analystId);
    await this.queue?.publish('campaign.disputed', { campaign_id: id, transitioned_by: analystId });
    return result;
  }

  async retractCampaign(id: string, dto: CampaignRetractDto, guardianId: string) {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (!RETRACTABLE.includes(campaign.status)) {
      throw new ConflictException(`Cannot retract campaign in status '${campaign.status}'`);
    }
    const result = await this.db.transitionCampaignState(id, 'retracted', dto, guardianId);
    await this.queue?.publish('campaign.retracted', {
      campaign_id: id,
      transitioned_by: guardianId,
    });
    return result;
  }

  async openCampaign(id: string, actorSub: string): Promise<void> {
    const campaign = await this.db.findCampaignById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    if (campaign.state !== 'detected') {
      throw new ConflictException(`Cannot open campaign in state ${campaign.state}`);
    }
    await this.db.transitionCampaignState(id, 'under_review', {}, actorSub);
  }
}
```

Add POST routes to `campaign.controller.ts`:

```typescript
// Add to campaign.controller.ts (after existing GET routes)
import { Body, HttpCode, ParseUUIDPipe, Post, Req, Request } from '@nestjs/common';
import { CampaignConfirmDto } from './dto/campaign-confirm.dto';
import { CampaignDisputeDto } from './dto/campaign-dispute.dto';
import { CampaignRetractDto } from './dto/campaign-retract.dto';

@Post(':id/open')
@HttpCode(204)
async open(@Param('id', ParseUUIDPipe) id: string, @Req() req: any): Promise<void> {
  await this.campaignService.openCampaign(id, req.user.sub);
}

@Post(':id/confirm')
confirmCampaign(@Param('id') id: string, @Body() dto: CampaignConfirmDto, @Request() req: any) {
  return this.campaignService.confirmCampaign(id, dto, req.user.sub);
}

@Post(':id/dispute')
disputeCampaign(@Param('id') id: string, @Body() dto: CampaignDisputeDto, @Request() req: any) {
  return this.campaignService.disputeCampaign(id, dto, req.user.sub);
}

@Post(':id/retract')
@Roles('guardian', 'staff')   // override class-level roles
retractCampaign(@Param('id') id: string, @Body() dto: CampaignRetractDto, @Request() req: any) {
  return this.campaignService.retractCampaign(id, dto, req.user.sub);
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/unit/campaign/campaign-transitions.spec.ts
```

Expected: All 6 tests PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/dashboard/campaign/ tests/unit/campaign/campaign-transitions.spec.ts
git commit -m "feat(campaign): add state transition endpoints (open/confirm/dispute/retract) with RabbitMQ publishing"
```

---

## Task 5: Guardian weighted vote service

**Files:**

- Create: `apps/api/src/app/modules/dashboard/guardian/dto/guardian-vote.dto.ts`
- Create: `apps/api/src/app/modules/dashboard/guardian/dto/guardian-vote-response.dto.ts`
- Create: `apps/api/src/app/modules/dashboard/guardian/dto/guardian-escalate.dto.ts`
- Create: `apps/api/src/app/modules/dashboard/guardian/guardian-vote.service.ts`
- Create: `apps/api/src/app/modules/dashboard/guardian/guardian.controller.ts`
- Create: `tests/unit/guardian/guardian-vote.service.spec.ts`
- Create: `tests/unit/guardian/guardian.controller.spec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/unit/guardian/guardian-vote.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GuardianVoteService } from '../../../apps/api/src/app/modules/dashboard/guardian/guardian-vote.service';

// Weighted formula: Σ(vote_i × bridging_score_i) / Σ(bridging_score_i) >= 0.66
// vote_i: 1 for 'confirm', 0 for 'reject'
// Diversity (coefficient of variation of bridging scores) must also be >= 0.4

const mockDb = {
  findCampaign: vi.fn(),
  recordVote: vi.fn(),
  findVotesForCampaign: vi.fn(),
  findGuardianBridgingScore: vi.fn(),
  transitionCampaignState: vi.fn(),
};

describe('GuardianVoteService', () => {
  let service: GuardianVoteService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new GuardianVoteService(mockDb as any);
  });

  it('records vote and returns non-consensus result when threshold not met', async () => {
    mockDb.findCampaign.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.findGuardianBridgingScore.mockResolvedValue(0.8);
    mockDb.recordVote.mockResolvedValue({ vote_id: 'v1' });
    mockDb.findVotesForCampaign.mockResolvedValue([
      { guardianId: 'g1', vote: 'confirm', bridging_score: 0.8 },
    ]);

    const result = await service.castVote(
      {
        campaign_id: 'abc',
        vote: 'confirm',
        rationale: 'Clear CIB signals present here.',
      },
      'g1'
    );

    expect(result.consensus_reached).toBe(false);
    expect(result.new_campaign_status).toBe(null);
  });

  it('reaches confirm consensus when weighted score >= 0.66 and diversity >= 0.4', async () => {
    mockDb.findCampaign.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.findGuardianBridgingScore.mockResolvedValue(0.9);
    mockDb.recordVote.mockResolvedValue({ vote_id: 'v2' });
    // 3 guardians, all confirm, scores [0.2, 0.6, 0.9]: mean=0.567, std≈0.287, cv≈0.506 >= 0.4
    // weighted = (0.2+0.6+0.9) / (0.2+0.6+0.9) = 1.0 >= 0.66 → confirm threshold met
    mockDb.findVotesForCampaign.mockResolvedValue([
      { guardianId: 'g1', vote: 'confirm', bridging_score: 0.2 },
      { guardianId: 'g2', vote: 'confirm', bridging_score: 0.6 },
      { guardianId: 'g3', vote: 'confirm', bridging_score: 0.9 },
    ]);
    mockDb.transitionCampaignState.mockResolvedValue({ new_status: 'confirmed' });

    const result = await service.castVote(
      {
        campaign_id: 'abc',
        vote: 'confirm',
        rationale: 'All evidence supports confirmation.',
      },
      'g3'
    );

    expect(result.consensus_reached).toBe(true);
    expect(result.new_campaign_status).toBe('confirmed');
  });

  it('computes weighted score correctly (manual check)', () => {
    // votes: g1 confirm (bs=0.6), g2 reject (bs=0.4), g3 confirm (bs=0.8)
    // weighted = (1*0.6 + 0*0.4 + 1*0.8) / (0.6+0.4+0.8) = 1.4/1.8 = 0.778 >= 0.66 → confirm
    const votes = [
      { vote: 'confirm', bridging_score: 0.6 },
      { vote: 'reject', bridging_score: 0.4 },
      { vote: 'confirm', bridging_score: 0.8 },
    ];
    const score = service.computeWeightedScore(votes as any);
    expect(score).toBeCloseTo(0.778, 2);
  });

  it('diversity below 0.4 prevents consensus even with score >= 0.66', async () => {
    mockDb.findCampaign.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.findGuardianBridgingScore.mockResolvedValue(0.9);
    mockDb.recordVote.mockResolvedValue({ vote_id: 'v3' });
    // 3 guardians all with identical bridging scores → CV = std/mean = 0/0.9 = 0
    // diversity (coefficient of variation) = 0 < 0.4 threshold → consensus blocked
    mockDb.findVotesForCampaign.mockResolvedValue([
      { guardianId: 'g1', vote: 'confirm', bridging_score: 0.9 },
      { guardianId: 'g2', vote: 'confirm', bridging_score: 0.9 },
      { guardianId: 'g3', vote: 'confirm', bridging_score: 0.9 },
    ]);

    const result = await service.castVote(
      {
        campaign_id: 'abc',
        vote: 'confirm',
        rationale: 'Strong signals detected here.',
      },
      'g3'
    );

    // All identical bridging scores → zero diversity → consensus blocked despite high weighted score
    expect(result.consensus_reached).toBe(false);
  });
});
```

Also add the controller spec:

```typescript
// tests/unit/guardian/guardian.controller.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GuardianController } from '../../../apps/api/src/app/modules/dashboard/guardian/guardian.controller';

const mockVoteService = { castVote: vi.fn() };
const mockCampaignService = { getGuardianQueue: vi.fn() };
const mockAmqp = { publish: vi.fn() };

const mockReq = (sub: string) => ({ user: { sub } });

describe('GuardianController', () => {
  let controller: GuardianController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new GuardianController(
      mockVoteService as any,
      mockCampaignService as any,
      mockAmqp as any
    );
  });

  it('getQueue calls campaignService.getGuardianQueue with user id', async () => {
    mockCampaignService.getGuardianQueue.mockResolvedValue([
      { campaign_id: 'c1', status: 'under_review', name: 'Test' },
    ]);
    const result = await controller.getQueue(mockReq('g1') as any);
    expect(mockCampaignService.getGuardianQueue).toHaveBeenCalledWith('g1');
    expect(Array.isArray(result)).toBe(true);
    expect((result as any[])[0].campaign_id).toBe('c1');
  });

  it('escalate publishes to RabbitMQ campaigns exchange and returns escalated_at', async () => {
    mockAmqp.publish.mockResolvedValue(undefined);
    const dto = {
      campaign_id: 'c1',
      escalation_reason: 'Needs senior review due to severity level.',
    };
    const result = await controller.escalate(dto as any, mockReq('g1') as any);
    expect(mockAmqp.publish).toHaveBeenCalledWith(
      'campaigns',
      'campaign.escalation',
      expect.objectContaining({
        campaign_id: 'c1',
        escalated_by: 'g1',
        reason: dto.escalation_reason,
      })
    );
    expect(result).toHaveProperty('campaign_id', 'c1');
    expect(result).toHaveProperty('escalated_at');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/unit/guardian/guardian-vote.service.spec.ts tests/unit/guardian/guardian.controller.spec.ts
```

Expected: FAIL — module not found

- [ ] **Step 3: Implement the guardian vote service**

```typescript
// apps/api/src/app/modules/dashboard/guardian/guardian-vote.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';

interface VoteRecord {
  vote: 'confirm' | 'reject';
  bridging_score: number;
  guardianId: string;
}

const VOTE_THRESHOLD = 0.66;
const ENTROPY_THRESHOLD = 0.4;
const MIN_VOTES = 3;

@Injectable()
export class GuardianVoteService {
  constructor(private readonly db: any) {}

  async castVote(
    dto: { campaign_id: string; vote: 'confirm' | 'reject'; rationale: string },
    guardianId: string
  ) {
    const campaign = await this.db.findCampaign(dto.campaign_id);
    if (!campaign) throw new NotFoundException(`Campaign ${dto.campaign_id} not found`);

    const bridgingScore = await this.db.findGuardianBridgingScore(guardianId);
    const { vote_id } = await this.db.recordVote({
      campaign_id: dto.campaign_id,
      guardianId,
      vote: dto.vote,
      rationale: dto.rationale,
      bridging_score: bridgingScore,
    });

    const allVotes: VoteRecord[] = await this.db.findVotesForCampaign(dto.campaign_id);
    const consensusResult = this.evaluateConsensus(allVotes);

    let new_campaign_status: string | null = null;
    if (consensusResult.reached) {
      const newStatus = consensusResult.decision === 'confirm' ? 'confirmed' : 'disputed';
      await this.db.transitionCampaignState(dto.campaign_id, newStatus, {}, guardianId);
      new_campaign_status = newStatus;
    }

    return {
      campaign_id: dto.campaign_id,
      vote_id,
      vote: dto.vote,
      votes_recorded: allVotes.length,
      votes_required: MIN_VOTES,
      consensus_reached: consensusResult.reached,
      new_campaign_status,
    };
  }

  /** Public for direct unit testing of the formula */
  computeWeightedScore(votes: VoteRecord[]): number {
    const totalWeight = votes.reduce((sum, v) => sum + v.bridging_score, 0);
    if (totalWeight === 0) return 0;
    const weightedSum = votes
      .filter((v) => v.vote === 'confirm')
      .reduce((sum, v) => sum + v.bridging_score, 0);
    return weightedSum / totalWeight;
  }

  private computeDiversityScore(votes: VoteRecord[]): number {
    if (votes.length < 2) return 0;
    // Diversity = coefficient of variation (std / mean) of bridging scores, capped at 1.0.
    // Identical scores → CV = 0 (no diversity); varied scores → CV > 0.
    const scores = votes.map((v) => v.bridging_score);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (mean === 0) return 0;
    const variance = scores.map((s) => (s - mean) ** 2).reduce((a, b) => a + b, 0) / scores.length;
    const std = Math.sqrt(variance);
    const cv = std / mean;
    return Math.min(1.0, cv); // normalise to [0,1]
  }

  private evaluateConsensus(votes: VoteRecord[]): {
    reached: boolean;
    decision: 'confirm' | 'reject' | null;
  } {
    if (votes.length < MIN_VOTES) return { reached: false, decision: null };

    const weightedScore = this.computeWeightedScore(votes);
    const diversity = this.computeDiversityScore(votes);

    if (diversity < ENTROPY_THRESHOLD) return { reached: false, decision: null };

    if (weightedScore >= VOTE_THRESHOLD) return { reached: true, decision: 'confirm' };
    if (weightedScore <= 1 - VOTE_THRESHOLD) return { reached: true, decision: 'reject' };
    return { reached: false, decision: null };
  }
}
```

```typescript
// apps/api/src/app/modules/dashboard/guardian/dto/guardian-vote.dto.ts
import { IsEnum, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
export class GuardianVoteDto {
  @IsUUID() campaign_id: string;
  @IsEnum(['confirm', 'reject']) vote: 'confirm' | 'reject';
  @IsString() @MinLength(10) @MaxLength(1000) rationale: string;
}
```

```typescript
// apps/api/src/app/modules/dashboard/guardian/dto/guardian-escalate.dto.ts
import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
export class GuardianEscalateDto {
  @IsUUID() campaign_id: string;
  @IsString() @MinLength(20) @MaxLength(2000) escalation_reason: string;
}
```

Add `getGuardianQueue(guardianId)` method to `campaign.service.ts`:

```typescript
// Add to campaign.service.ts
async getGuardianQueue(guardianId: string) {
  // Returns campaigns in detected/under_review state where this guardian has not yet voted
  return this.db.findCampaignsAwaitingGuardianVote(guardianId);
}
```

```typescript
// apps/api/src/app/modules/dashboard/guardian/guardian.controller.ts
import { Body, Controller, Get, Post, Request, UseGuards } from '@nestjs/common';
import { RabbitmqService } from '../../../../../../libs/common/rabbitmq/rabbitmq.service';
import { JwtAuthGuard } from '../../../../../../libs/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../../../libs/common/guards/roles.guard';
import { Roles } from '../../../../../../libs/common/decorators/roles.decorator';
import { CampaignService } from '../campaign/campaign.service';
import { GuardianVoteService } from './guardian-vote.service';
import { GuardianVoteDto } from './dto/guardian-vote.dto';
import { GuardianEscalateDto } from './dto/guardian-escalate.dto';

@Controller({ path: 'guardian', version: '1' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('guardian', 'staff')
export class GuardianController {
  constructor(
    private readonly voteService: GuardianVoteService,
    private readonly campaignService: CampaignService,
    private readonly rabbitmq: RabbitmqService
  ) {}

  @Get('queue')
  getQueue(@Request() req: any) {
    return this.campaignService.getGuardianQueue(req.user.sub);
  }

  @Post('vote')
  castVote(@Body() dto: GuardianVoteDto, @Request() req: any) {
    return this.voteService.castVote(dto, req.user.sub);
  }

  @Post('escalate')
  async escalate(@Body() dto: GuardianEscalateDto, @Request() req: any) {
    const escalated_at = new Date().toISOString();
    await this.rabbitmq.publishToExchange('campaigns', 'campaign.escalation', {
      campaign_id: dto.campaign_id,
      escalated_by: req.user.sub,
      escalated_at,
      reason: dto.escalation_reason,
    });
    return { campaign_id: dto.campaign_id, escalated_at };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/unit/guardian/guardian-vote.service.spec.ts tests/unit/guardian/guardian.controller.spec.ts
```

Expected: All 4 vote service tests and all 2 controller tests PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/dashboard/guardian/ \
  tests/unit/guardian/guardian-vote.service.spec.ts \
  tests/unit/guardian/guardian.controller.spec.ts
git commit -m "feat(guardian): add weighted vote service, getQueue DB query, and escalate RabbitMQ publish"
```

---

## Task 6: Evidence permalink generation + retrieval (SHA-256 bundle hash)

**Files:**

- Create: `apps/api/src/app/modules/dashboard/campaign/permalink.service.ts`
- Create: `apps/api/src/app/modules/dashboard/campaign/dto/campaign-permalink-response.dto.ts`
- Modify: `apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts`
- Create: `tests/unit/campaign/permalink.service.spec.ts`

The permalink URL is `/v1/evidence/:hash` where `hash = SHA-256(canonical JSON of STIX bundle)`.

- [ ] **Step 1: Write the failing test**

```typescript
// tests/unit/campaign/permalink.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as crypto from 'crypto';
import { NotFoundException } from '@nestjs/common';
import { PermalinkService } from '../../../apps/api/src/app/modules/dashboard/campaign/permalink.service';

const mockDb = {
  findCampaignById: vi.fn(),
  findOrCreatePermalink: vi.fn(),
  findPermalinkByHash: vi.fn(),
};

describe('PermalinkService', () => {
  let service: PermalinkService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PermalinkService(mockDb as any);
  });

  it('generates deterministic SHA-256 hash from canonical bundle JSON', () => {
    const bundle = { id: 'bundle--123', type: 'bundle', objects: [] };
    const hash1 = service.computeBundleHash(bundle);
    const hash2 = service.computeBundleHash(bundle);
    expect(hash1).toBe(hash2);
    expect(hash1).toMatch(/^[a-f0-9]{64}$/); // 256-bit hex
  });

  it('canonical JSON is key-sorted to ensure determinism (top-level keys)', () => {
    const bundleA = { type: 'bundle', id: 'bundle--123', objects: [] };
    const bundleB = { id: 'bundle--123', type: 'bundle', objects: [] };
    expect(service.computeBundleHash(bundleA)).toBe(service.computeBundleHash(bundleB));
  });

  it('canonical JSON is key-sorted recursively for nested objects', () => {
    const bundleA = {
      type: 'bundle',
      id: 'bundle--123',
      meta: { z_field: 'z', a_field: 'a', nested: { z_inner: 1, a_inner: 2 } },
    };
    const bundleB = {
      id: 'bundle--123',
      type: 'bundle',
      meta: { a_field: 'a', nested: { a_inner: 2, z_inner: 1 }, z_field: 'z' },
    };
    // Same content, different key ordering at multiple depths — must produce same hash
    expect(service.computeBundleHash(bundleA)).toBe(service.computeBundleHash(bundleB));
  });

  it('returns permalink URL for confirmed campaign', async () => {
    const campaign = {
      campaign_id: 'abc',
      status: 'confirmed',
      name: 'Test',
      confidence: 0.9,
      narrative_summary: 'test',
      evidence_chain_summary: 'test',
      confirmed_by: 'analyst',
      confirmed_at: '2026-05-17',
      first_seen: '2026-01-01',
      last_seen: '2026-05-01',
      account_count: 100,
    };
    mockDb.findCampaignById.mockResolvedValue(campaign);
    mockDb.findOrCreatePermalink.mockResolvedValue({
      hash: 'a'.repeat(64),
      permalink_url: 'https://dissipate.io/c/abc',
      signed_at: '2026-05-17T00:00:00Z',
    });
    const result = await service.getPermalink('abc');
    expect(result.permalink_url).toContain('dissipate.io');
    expect(result.algorithm).toBe('SHA-256');
  });

  it('throws NotFoundException for unconfirmed campaign', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    await expect(service.getPermalink('abc')).rejects.toThrow(NotFoundException);
  });

  it('resolves evidence by hash', async () => {
    const hash = 'b'.repeat(64);
    mockDb.findPermalinkByHash.mockResolvedValue({ campaign_id: 'abc', bundle_snapshot: '{}' });
    const result = await service.getEvidenceByHash(hash);
    expect(result.campaign_id).toBe('abc');
  });

  it('throws NotFoundException for unknown hash', async () => {
    mockDb.findPermalinkByHash.mockResolvedValue(null);
    await expect(service.getEvidenceByHash('c'.repeat(64))).rejects.toThrow(NotFoundException);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/unit/campaign/permalink.service.spec.ts
```

Expected: FAIL — module not found

- [ ] **Step 3: Implement PermalinkService and evidence controller route**

```typescript
// apps/api/src/app/modules/dashboard/campaign/permalink.service.ts
import * as crypto from 'crypto';
import { Injectable, NotFoundException } from '@nestjs/common';

/**
 * Recursively sorts all object keys so that JSON.stringify produces a
 * canonical (deterministic) representation regardless of insertion order.
 * Arrays are preserved as-is (element order is significant in STIX bundles).
 */
function sortKeysDeep(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(sortKeysDeep);
  if (obj !== null && typeof obj === 'object') {
    return Object.keys(obj as object)
      .sort()
      .reduce(
        (acc, key) => {
          acc[key] = sortKeysDeep((obj as Record<string, unknown>)[key]);
          return acc;
        },
        {} as Record<string, unknown>
      );
  }
  return obj;
}

@Injectable()
export class PermalinkService {
  constructor(private readonly db: any) {}

  computeBundleHash(bundle: Record<string, unknown>): string {
    const canonical = JSON.stringify(sortKeysDeep(bundle));
    return crypto.createHash('sha256').update(canonical).digest('hex');
  }

  async getPermalink(campaignId: string) {
    const campaign = await this.db.findCampaignById(campaignId);
    if (!campaign) throw new NotFoundException(`Campaign ${campaignId} not found`);
    if (campaign.status !== 'confirmed') {
      throw new NotFoundException('Permalink only available for confirmed campaigns');
    }

    const record = await this.db.findOrCreatePermalink(campaignId);
    return {
      campaign_id: campaignId,
      permalink_url: record.permalink_url,
      verify_url: `${record.permalink_url}/verify`,
      signed_at: record.signed_at,
      algorithm: 'SHA-256' as const,
      snapshot: {
        confidence: campaign.confidence,
        narrative_summary: campaign.narrative_summary,
        evidence_chain_summary: campaign.evidence_chain_summary,
        timeline: {
          first_seen: campaign.first_seen,
          last_seen: campaign.last_seen,
          confirmed_at: campaign.confirmed_at,
        },
        account_count: campaign.account_count,
        confirmed_by: campaign.confirmed_by,
      },
    };
  }

  async getEvidenceByHash(hash: string) {
    const record = await this.db.findPermalinkByHash(hash);
    if (!record) throw new NotFoundException(`Evidence hash ${hash} not found`);
    return record;
  }
}
```

Add to `campaign.controller.ts`:

```typescript
// Add route to campaign.controller.ts
@Get(':id/permalink')
getPermalink(@Param('id') id: string) {
  return this.permalinkService.getPermalink(id);
}
```

Add evidence route to a separate `evidence.controller.ts`:

```typescript
// apps/api/src/app/modules/dashboard/campaign/evidence.controller.ts
import { Controller, Get, Param } from '@nestjs/common';
import { PermalinkService } from './permalink.service';

@Controller({ path: 'evidence', version: '1' })
export class EvidenceController {
  constructor(private readonly permalinkService: PermalinkService) {}

  @Get(':hash')
  getEvidence(@Param('hash') hash: string) {
    return this.permalinkService.getEvidenceByHash(hash);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/unit/campaign/permalink.service.spec.ts
```

Expected: All 7 tests PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/dashboard/campaign/permalink.service.ts \
  apps/api/src/app/modules/dashboard/campaign/evidence.controller.ts \
  tests/unit/campaign/permalink.service.spec.ts
git commit -m "feat(campaign): add evidence permalink generation with SHA-256 bundle hash"
```

---

## Task 7: STIX 2.1 bundle builder

**Files:**

- Create: `apps/api/src/app/modules/enterprise/stix/stix-exporter.service.ts`
- Create: `apps/api/src/app/modules/enterprise/stix/stix-types.ts`
- Create: `apps/api/src/app/modules/enterprise/enterprise-campaign.controller.ts`
- Create: `tests/unit/stix/stix-exporter.service.spec.ts`
- Create: `tests/unit/enterprise/enterprise-campaign.controller.spec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/unit/stix/stix-exporter.service.spec.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { StixExporterService } from '../../../apps/api/src/app/modules/enterprise/stix/stix-exporter.service';

const confirmedCampaign = {
  campaign_id: 'dsp-camp-001',
  name: 'CIB-2026-A',
  status: 'confirmed',
  coordination_score: 0.87,
  confidence: 0.87,
  confidence_breakdown: { structural: 0.9, temporal: 0.8, content: 0.85, behavioral: 0.9 },
  platforms: ['twitter', 'facebook'],
  account_count: 342,
  observation_count: 12400,
  first_seen: '2026-01-01T00:00:00Z',
  last_seen: '2026-05-01T00:00:00Z',
  narrative_summary: 'Coordinated narrative amplification targeting election discourse.',
  primary_narratives: ['election fraud claims', 'voter suppression'],
  primary_hashtags: ['#StopTheSteal', '#RiggedElection'],
  coordination_types: ['temporal_co_action', 'url_co_share'],
  mean_time_delta_s: 4.2,
  confirmed_at: '2026-05-10T00:00:00Z',
  human_review_status: 'confirmed',
  permalink: 'https://dissipate.io/c/dsp-camp-001',
};

describe('StixExporterService', () => {
  let service: StixExporterService;

  beforeEach(() => {
    service = new StixExporterService();
  });

  it('throws when coordination_score < 0.7', () => {
    expect(() => service.buildBundle({ ...confirmedCampaign, coordination_score: 0.69 })).toThrow(
      ForbiddenException
    );
  });

  it('STIX IDs are deterministic (same input → same UUID)', () => {
    const bundle1 = service.buildBundle(confirmedCampaign);
    const bundle2 = service.buildBundle(confirmedCampaign);
    const campaign1 = bundle1.objects.find((o: any) => o.type === 'campaign');
    const campaign2 = bundle2.objects.find((o: any) => o.type === 'campaign');
    expect(campaign1.id).toBe(campaign2.id);
  });

  it('bundle contains campaign, threat-actor, indicator, sighting, report objects', () => {
    const bundle = service.buildBundle(confirmedCampaign);
    const types = bundle.objects.map((o: any) => o.type);
    expect(types).toContain('campaign');
    expect(types).toContain('threat-actor');
    expect(types).toContain('indicator');
    expect(types).toContain('sighting');
    expect(types).toContain('report');
  });

  it('x_dissipate_account_pseudonyms is NEVER present in any object', () => {
    const bundle = service.buildBundle(confirmedCampaign);
    for (const obj of bundle.objects) {
      expect(obj).not.toHaveProperty('x_dissipate_account_pseudonyms');
    }
  });

  it('assigns TLP:WHITE for coordination_score >= 0.85', () => {
    const bundle = service.buildBundle(confirmedCampaign); // score=0.87
    const campaign = bundle.objects.find((o: any) => o.type === 'campaign');
    expect(campaign.object_marking_refs).toEqual(
      expect.arrayContaining([expect.stringContaining('marking-definition')])
    );
    const markingDef = bundle.objects.find(
      (o: any) => o.type === 'marking-definition' && o.definition?.tlp === 'white'
    );
    expect(markingDef).toBeDefined();
  });

  it('assigns TLP:GREEN for coordination_score 0.70–0.84', () => {
    const bundle = service.buildBundle({ ...confirmedCampaign, coordination_score: 0.75 });
    const markingDef = bundle.objects.find(
      (o: any) => o.type === 'marking-definition' && o.definition?.tlp === 'green'
    );
    expect(markingDef).toBeDefined();
  });

  it('all STIX objects have spec_version: "2.1"', () => {
    const bundle = service.buildBundle(confirmedCampaign);
    const sdos = bundle.objects.filter((o: any) => o.type !== 'marking-definition');
    for (const obj of sdos) {
      expect(obj.spec_version).toBe('2.1');
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/unit/stix/stix-exporter.service.spec.ts
```

Expected: FAIL — module not found

- [ ] **Step 3: Implement the STIX exporter**

```typescript
// apps/api/src/app/modules/enterprise/stix/stix-types.ts
export interface StixBundle {
  type: 'bundle';
  id: string;
  objects: StixObject[];
}
export type StixObject = Record<string, unknown>;
```

```typescript
// apps/api/src/app/modules/enterprise/stix/stix-exporter.service.ts
import { ForbiddenException, Injectable } from '@nestjs/common';
import { v4 as uuidv4, v5 as uuidv5 } from 'uuid';
import { StixBundle, StixObject } from './stix-types';

// Fixed namespace UUID for deterministic STIX IDs (OASIS STIX §2.9)
const DISSIPATE_STIX_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

const TLP_WHITE_ID = 'marking-definition--613f2e26-407d-48c7-9eca-b8e91df99dc9';
const TLP_GREEN_ID = 'marking-definition--34098fce-860f-479c-ad6c-6b7f2e78f0db';
const TLP_AMBER_ID = 'marking-definition--f88d31f6-1f96-40a9-a98c-3d0e4b7f3d6c';

@Injectable()
export class StixExporterService {
  buildBundle(campaign: Record<string, any>): StixBundle {
    if (campaign.coordination_score < 0.7) {
      throw new ForbiddenException('Campaign coordination_score below export threshold (0.7)');
    }

    const tlpMarkingId = this.selectTlp(campaign.coordination_score);
    const markingDefs = this.buildMarkingDefinitions();

    const stixCampaign = this.buildCampaign(campaign, tlpMarkingId);
    const threatActor = this.buildThreatActor(campaign, tlpMarkingId);
    const indicators = this.buildIndicators(campaign, tlpMarkingId);
    const sightings = this.buildSightings(campaign, indicators, tlpMarkingId);
    const report = this.buildReport(
      campaign,
      [stixCampaign, threatActor, ...indicators, ...sightings],
      tlpMarkingId
    );

    return {
      type: 'bundle',
      id: `bundle--${uuidv4()}`,
      objects: [...markingDefs, stixCampaign, threatActor, ...indicators, ...sightings, report],
    };
  }

  private stixId(type: string, dissipateId: string): string {
    return `${type}--${uuidv5(`dissipate:${type}:${dissipateId}`, DISSIPATE_STIX_NAMESPACE)}`;
  }

  private selectTlp(score: number): string {
    if (score >= 0.85) return TLP_WHITE_ID;
    if (score >= 0.7) return TLP_GREEN_ID;
    return TLP_AMBER_ID;
  }

  private buildMarkingDefinitions(): StixObject[] {
    return [
      {
        type: 'marking-definition',
        spec_version: '2.1',
        id: TLP_WHITE_ID,
        created: '2017-01-20T00:00:00Z',
        definition_type: 'tlp',
        definition: { tlp: 'white' },
      },
      {
        type: 'marking-definition',
        spec_version: '2.1',
        id: TLP_GREEN_ID,
        created: '2017-01-20T00:00:00Z',
        definition_type: 'tlp',
        definition: { tlp: 'green' },
      },
      {
        type: 'marking-definition',
        spec_version: '2.1',
        id: TLP_AMBER_ID,
        created: '2017-01-20T00:00:00Z',
        definition_type: 'tlp',
        definition: { tlp: 'amber' },
      },
    ];
  }

  private buildCampaign(campaign: Record<string, any>, tlpId: string): StixObject {
    return {
      type: 'campaign',
      spec_version: '2.1',
      id: this.stixId('campaign', campaign.campaign_id),
      created: campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      name: campaign.name,
      description: campaign.narrative_summary,
      first_seen: campaign.first_seen,
      last_seen: campaign.last_seen,
      objective: campaign.primary_narratives?.join('; ') ?? '',
      aliases: [],
      object_marking_refs: [tlpId],
      x_dissipate_coordination_score: campaign.coordination_score,
      x_dissipate_account_count: campaign.account_count,
      x_dissipate_observation_count: campaign.observation_count,
      x_dissipate_platforms: campaign.platforms,
      x_dissipate_coordination_types: campaign.coordination_types,
      x_dissipate_mean_time_delta_s: campaign.mean_time_delta_s,
      x_dissipate_primary_narratives: campaign.primary_narratives,
      x_dissipate_primary_hashtags: campaign.primary_hashtags,
      x_dissipate_confidence_breakdown: campaign.confidence_breakdown,
      x_dissipate_human_review_status: 'confirmed',
      x_dissipate_permalink: campaign.permalink,
      // x_dissipate_account_pseudonyms intentionally OMITTED (ADR-013)
    };
  }

  private buildThreatActor(campaign: Record<string, any>, tlpId: string): StixObject {
    return {
      type: 'threat-actor',
      spec_version: '2.1',
      id: this.stixId('threat-actor', campaign.campaign_id),
      created: campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      name: `Cluster-${campaign.campaign_id}`,
      description: `${campaign.account_count} coordinated accounts — aggregate cluster`,
      sophistication: 'minimal',
      resource_level: 'organization',
      object_marking_refs: [tlpId],
      x_dissipate_account_count: campaign.account_count,
      x_dissipate_platforms: campaign.platforms,
      // x_dissipate_account_pseudonyms intentionally OMITTED
    };
  }

  private buildIndicators(campaign: Record<string, any>, tlpId: string): StixObject[] {
    return (campaign.coordination_types ?? []).map((coordType: string) => ({
      type: 'indicator',
      spec_version: '2.1',
      id: this.stixId('indicator', `${campaign.campaign_id}:${coordType}`),
      created: campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      name: `${coordType} pattern — ${campaign.name}`,
      description: `Behavioral coordination indicator for ${coordType}`,
      pattern_type: 'stix',
      pattern: `[x-dissipate-behavioral-pattern:type = '${coordType}']`,
      valid_from: campaign.first_seen,
      object_marking_refs: [tlpId],
      x_dissipate_pattern_type: coordType,
      x_dissipate_detection_method: 'statistical_correlation',
      x_dissipate_window_size_s: campaign.mean_time_delta_s * 10,
      x_dissipate_min_account_count: Math.min(10, campaign.account_count),
      x_dissipate_platform: campaign.platforms?.[0] ?? 'unknown',
    }));
  }

  private buildSightings(
    campaign: Record<string, any>,
    indicators: StixObject[],
    tlpId: string
  ): StixObject[] {
    return indicators.map((indicator: any) => ({
      type: 'sighting',
      spec_version: '2.1',
      id: this.stixId('sighting', `${campaign.campaign_id}:${indicator.id}`),
      created: campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      sighting_of_ref: indicator.id,
      first_seen: campaign.first_seen,
      last_seen: campaign.last_seen,
      count: campaign.observation_count,
      object_marking_refs: [tlpId],
      x_dissipate_platform: indicator.x_dissipate_platform,
      // Observer collector IDs intentionally OMITTED
    }));
  }

  private buildReport(
    campaign: Record<string, any>,
    objects: StixObject[],
    tlpId: string
  ): StixObject {
    return {
      type: 'report',
      spec_version: '2.1',
      id: this.stixId('report', campaign.campaign_id),
      created: campaign.confirmed_at ?? campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      name: `CIB Campaign Report: ${campaign.name}`,
      published: campaign.confirmed_at ?? campaign.last_seen,
      object_refs: objects.map((o: any) => o.id),
      object_marking_refs: [tlpId],
    };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/unit/stix/stix-exporter.service.spec.ts
```

Expected: All 7 tests PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/enterprise/stix/ tests/unit/stix/stix-exporter.service.spec.ts
git commit -m "feat(stix): add STIX 2.1 bundle builder with TLP marking and no-pseudonym enforcement"
```

- [ ] **Step 6: Add TAXII 2.1 controller and enterprise campaign controller**

```typescript
// apps/api/src/app/modules/enterprise/taxii/taxii.controller.ts
import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { EnterpriseApiKeyGuard } from '../../../../../../libs/common/guards/enterprise-api-key.guard';

@Controller('taxii2')
export class TaxiiController {
  @Get()
  getDiscovery() {
    return { title: 'Dissipate TAXII Server', api_roots: ['/taxii2/roots/dissipate'] };
  }

  @Get('roots')
  getRoots() {
    return [
      {
        title: 'Dissipate',
        api_root: '/taxii2/roots/dissipate',
        versions: ['application/taxii+json;version=2.1'],
      },
    ];
  }

  @Get('roots/dissipate')
  getApiRoot() {
    return { title: 'Dissipate Intelligence', api_version: '2.1', max_content_length: 10485760 };
  }

  @Get('roots/dissipate/collections')
  @UseGuards(EnterpriseApiKeyGuard)
  getCollections() {
    return {
      collections: [
        {
          id: 'confirmed-campaigns',
          title: 'Confirmed CIB Campaigns',
          can_read: true,
          can_write: false,
        },
        {
          id: 'detected-campaigns',
          title: 'Auto-detected Campaigns',
          can_read: true,
          can_write: false,
        },
        { id: 'indicators', title: 'CIB Pattern Indicators', can_read: true, can_write: false },
      ],
    };
  }

  @Get('roots/dissipate/collections/:collectionId')
  @UseGuards(EnterpriseApiKeyGuard)
  getCollectionInfo(@Param('collectionId') id: string) {
    return { id, can_read: true, can_write: false };
  }

  @Get('roots/dissipate/collections/:collectionId/objects')
  @UseGuards(EnterpriseApiKeyGuard)
  async getObjects(
    @Param('collectionId') collectionId: string,
    @Query('added_after') addedAfter: string,
    @Query('limit') limit = '100',
    @Headers('accept') accept: string,
    @Res() res: any
  ) {
    // NOTE: @Res() bypasses NestJS's GlobalExceptionFilter, so TAXII errors must
    // be formatted as RFC 9457 Problem Details manually inside a try/catch.
    try {
      if (!accept?.includes('application/taxii+json;version=2.1')) {
        throw new BadRequestException('Accept: application/taxii+json;version=2.1 required');
      }
      const now = new Date().toISOString();
      res
        .header('Content-Type', 'application/taxii+json;version=2.1')
        .header('X-TAXII-Date-Added-First', addedAfter ?? now)
        .header('X-TAXII-Date-Added-Last', now)
        .send({ type: 'bundle', id: `bundle--${uuidv4()}`, objects: [], more: false });
    } catch (error: any) {
      // Emit RFC 9457 manually since @Res() bypasses GlobalExceptionFilter
      const status: number = error?.status ?? error?.response?.statusCode ?? 500;
      res
        .status(status)
        .header('Content-Type', 'application/problem+json')
        .send({
          type: `https://dissipate.io/errors/taxii/${status}`,
          title: error?.message ?? 'Internal Server Error',
          status,
          instance: `/taxii2/roots/dissipate/collections/${collectionId}/objects`,
        });
    }
  }
}
```

Add a spec for the TAXII controller to verify that errors produce `application/problem+json` (RFC 9457) when `@Res()` bypasses `GlobalExceptionFilter`:

```typescript
// tests/unit/enterprise/taxii.controller.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TaxiiController } from '../../../apps/api/src/app/modules/enterprise/taxii/taxii.controller';

function makeMockRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.header = vi.fn().mockReturnValue(res);
  res.send = vi.fn().mockReturnValue(res);
  return res;
}

describe('TaxiiController', () => {
  let controller: TaxiiController;

  beforeEach(() => {
    controller = new TaxiiController();
  });

  it('getObjects returns TAXII bundle with correct Content-Type when accept header is valid', async () => {
    const res = makeMockRes();
    await controller.getObjects(
      'confirmed-campaigns',
      undefined as any,
      '100',
      'application/taxii+json;version=2.1',
      res
    );
    expect(res.header).toHaveBeenCalledWith('Content-Type', 'application/taxii+json;version=2.1');
    expect(res.send).toHaveBeenCalledWith(expect.objectContaining({ type: 'bundle' }));
  });

  it('getObjects emits application/problem+json when accept header is missing (404-bypass test)', async () => {
    // Passing a wrong accept header causes BadRequestException inside @Res() handler.
    // Since @Res() bypasses GlobalExceptionFilter the controller must handle it manually.
    const res = makeMockRes();
    await controller.getObjects(
      'confirmed-campaigns',
      undefined as any,
      '100',
      'text/html', // wrong accept — triggers BadRequestException
      res
    );
    expect(res.header).toHaveBeenCalledWith('Content-Type', 'application/problem+json');
    const body = res.send.mock.calls[0][0];
    expect(body.status).toBe(400);
    expect(body.type).toContain('dissipate.io/errors/taxii/400');
    expect(body.instance).toContain('confirmed-campaigns');
  });
});
```

Add tests for `EnterpriseCampaignController` before implementing it (TDD). Add a new spec file:

```typescript
// tests/unit/enterprise/enterprise-campaign.controller.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { EnterpriseCampaignController } from '../../../apps/api/src/app/modules/enterprise/enterprise-campaign.controller';

const mockCampaignRepo = {
  findAll: vi.fn(),
  findById: vi.fn(),
};
const mockStixExporter = {
  buildBundle: vi.fn(),
};

describe('EnterpriseCampaignController', () => {
  let controller: EnterpriseCampaignController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new EnterpriseCampaignController(mockCampaignRepo as any, mockStixExporter as any);
  });

  it('listCampaigns returns paginated data from repository', async () => {
    mockCampaignRepo.findAll.mockResolvedValue({
      data: [{ campaign_id: 'c1', name: 'Test', status: 'confirmed' }],
      meta: { cursor: 'c1', has_more: false },
    });
    const result = await controller.listCampaigns({ limit: '20' });
    expect(result.data).toHaveLength(1);
    expect(result.data[0].campaign_id).toBe('c1');
    expect(mockCampaignRepo.findAll).toHaveBeenCalledWith({ cursor: undefined, limit: 20 });
  });

  it('getCampaignStix calls stixExporter.buildBundle and returns the bundle', async () => {
    const campaign = { campaign_id: 'c1', coordination_score: 0.87, status: 'confirmed' };
    mockCampaignRepo.findById.mockResolvedValue(campaign);
    const bundle = { type: 'bundle', id: 'bundle--uuid', objects: [{ type: 'campaign' }] };
    mockStixExporter.buildBundle.mockReturnValue(bundle);
    const result = await controller.getCampaignStix('c1');
    expect(mockStixExporter.buildBundle).toHaveBeenCalledWith(campaign);
    expect(result.objects).toHaveLength(1);
  });

  it('getCampaignStix throws NotFoundException when campaign not found', async () => {
    mockCampaignRepo.findById.mockResolvedValue(null);
    await expect(controller.getCampaignStix('missing')).rejects.toThrow(NotFoundException);
  });
});
```

```typescript
// apps/api/src/app/modules/enterprise/enterprise-campaign.controller.ts
import { Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { EnterpriseApiKeyGuard } from '../../../../../libs/common/guards/enterprise-api-key.guard';
import { RolesGuard } from '../../../../../libs/common/guards/roles.guard';
import { Roles } from '../../../../../libs/common/decorators/roles.decorator';
import { StixExporterService } from './stix/stix-exporter.service';

@Controller({ path: 'enterprise', version: '1' })
@UseGuards(EnterpriseApiKeyGuard, RolesGuard)
@Roles('enterprise')
export class EnterpriseCampaignController {
  constructor(
    private readonly campaignRepository: any,
    private readonly stixExporter: StixExporterService
  ) {}

  @Get('campaigns')
  async listCampaigns(@Query() query: Record<string, string>) {
    const limit = query.limit ? parseInt(query.limit, 10) : 20;
    const cursor = query.cursor ?? undefined;
    return this.campaignRepository.findAll({ cursor, limit });
  }

  @Get('campaigns/:id/stix')
  async getCampaignStix(@Param('id') id: string) {
    const campaign = await this.campaignRepository.findById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return this.stixExporter.buildBundle(campaign);
  }

  @Get('taxii/collections')
  redirectToTaxii() {
    return { redirect: '/taxii2/roots/dissipate/collections/' };
  }
}
```

- [ ] **Step 7: Run enterprise controller tests and TAXII RFC 9457 tests, then commit**

```bash
npx vitest run tests/unit/enterprise/enterprise-campaign.controller.spec.ts tests/unit/enterprise/taxii.controller.spec.ts
```

Expected: All 3 enterprise-campaign tests PASS. All 2 TAXII controller tests PASS (including the RFC 9457 `application/problem+json` assertion).

```bash
git add apps/api/src/app/modules/enterprise/ \
  tests/unit/stix/stix-exporter.service.spec.ts \
  tests/unit/enterprise/enterprise-campaign.controller.spec.ts \
  tests/unit/enterprise/taxii.controller.spec.ts
git commit -m "feat(enterprise): add TAXII 2.1 controller and enterprise campaign endpoints with real DB and STIX wiring"
```

---

## Task 8: GDPR transparency endpoint (banded observation counts)

**Files:**

- Create: `apps/api/src/app/modules/privacy/privacy.service.ts`
- Create: `apps/api/src/app/modules/privacy/privacy.controller.ts`
- Create: `apps/api/src/app/modules/privacy/dto/privacy-objection.dto.ts`
- Create: `tests/unit/privacy/privacy.service.spec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/unit/privacy/privacy.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PrivacyService } from '../../../apps/api/src/app/modules/privacy/privacy.service';

const mockDb = {
  findByPseudonym: vi.fn(),
  createDsarCase: vi.fn(),
};
const mockRedis = { set: vi.fn(), get: vi.fn() };
const mockNotifier = { sendAcknowledgement: vi.fn() };

describe('PrivacyService', () => {
  let service: PrivacyService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PrivacyService(mockDb as any, mockRedis as any, mockNotifier as any);
  });

  describe('bandObservationCount', () => {
    it('returns "1-10" for counts 1 through 10', () => {
      expect(service.bandObservationCount(1)).toBe('1-10');
      expect(service.bandObservationCount(10)).toBe('1-10');
    });
    it('returns "11-100" for counts 11 through 100', () => {
      expect(service.bandObservationCount(11)).toBe('11-100');
      expect(service.bandObservationCount(100)).toBe('11-100');
    });
    it('returns "101-1000" for counts 101 through 1000', () => {
      expect(service.bandObservationCount(101)).toBe('101-1000');
      expect(service.bandObservationCount(1000)).toBe('101-1000');
    });
    it('returns ">1000" for counts above 1000', () => {
      expect(service.bandObservationCount(1001)).toBe('>1000');
      expect(service.bandObservationCount(99999)).toBe('>1000');
    });
  });

  describe('getScoreInfo', () => {
    it('returns record_exists: false when pseudonym not found', async () => {
      mockDb.findByPseudonym.mockResolvedValue(null);
      mockRedis.get.mockResolvedValue(null);
      const result = await service.getScoreInfo('a'.repeat(64));
      expect(result.record_exists).toBe(false);
      expect(result.observation_count_band).toBeNull();
    });

    it('returns banded count, never exact count', async () => {
      mockDb.findByPseudonym.mockResolvedValue({
        pseudonym: 'a'.repeat(64),
        observation_count: 450,
        earliest_observation: '2026-01-01',
        latest_observation: '2026-05-01',
        campaign_membership: 'none',
        score_suppressed: false,
        data_categories: ['behavioral_metadata'],
      });
      mockRedis.get.mockResolvedValue(null);
      const result = await service.getScoreInfo('a'.repeat(64));
      expect(result.record_exists).toBe(true);
      expect(result.observation_count_band).toBe('101-1000');
      // Verify exact count is never exposed
      expect(result).not.toHaveProperty('observation_count');
    });

    it('sets score_suppressed: true when DSAR pending Redis key exists', async () => {
      mockDb.findByPseudonym.mockResolvedValue({
        pseudonym: 'b'.repeat(64),
        observation_count: 5,
        earliest_observation: '2026-01-01',
        latest_observation: '2026-05-01',
        campaign_membership: 'none',
        score_suppressed: false,
        data_categories: [],
      });
      mockRedis.get.mockResolvedValue('DSAR-2026-001'); // pending DSAR
      const result = await service.getScoreInfo('b'.repeat(64));
      expect(result.score_suppressed).toBe(true);
    });
  });

  describe('submitObjection', () => {
    it('creates DSAR case and sets Redis pending key when pseudonym provided', async () => {
      mockDb.createDsarCase.mockResolvedValue({
        dsar_case_id: 'uuid-1',
        case_reference: 'DSAR-2026-00001',
        sla_deadline: '2026-06-16T00:00:00Z',
      });
      mockNotifier.sendAcknowledgement.mockResolvedValue(undefined);

      const result = await service.submitObjection({
        request_type: 'art21_objection',
        contact_email: 'user@example.com',
        description: 'I object to processing of my data for the stated purpose.',
        account_pseudonym: 'c'.repeat(64),
        privacy_notice_acknowledged: true,
      });

      expect(result.status).toBe('received');
      expect(mockRedis.set).toHaveBeenCalledWith(
        `dsar:pending:${'c'.repeat(64)}`,
        'uuid-1',
        expect.any(Number)
      );
      expect(mockNotifier.sendAcknowledgement).toHaveBeenCalledWith(
        'user@example.com',
        expect.any(Object)
      );
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/unit/privacy/privacy.service.spec.ts
```

Expected: FAIL — module not found

- [ ] **Step 3: Implement privacy service and controller**

```typescript
// apps/api/src/app/modules/privacy/privacy.service.ts
import { Injectable } from '@nestjs/common';

const DSAR_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days

@Injectable()
export class PrivacyService {
  constructor(
    private readonly db: any,
    private readonly redis: any,
    private readonly notifier: any
  ) {}

  bandObservationCount(count: number): string {
    if (count <= 10) return '1-10';
    if (count <= 100) return '11-100';
    if (count <= 1000) return '101-1000';
    return '>1000';
  }

  async getScoreInfo(pseudonym: string) {
    const record = await this.db.findByPseudonym(pseudonym);
    if (!record) {
      return {
        pseudonym,
        record_exists: false,
        earliest_observation: null,
        latest_observation: null,
        observation_count_band: null,
        campaign_membership: null,
        score_suppressed: null,
        data_categories: null,
        lawful_basis: null,
        retention_policy_url: null,
      };
    }

    const pendingDsar = await this.redis.get(`dsar:pending:${pseudonym}`);
    const score_suppressed = pendingDsar !== null || record.score_suppressed;

    return {
      pseudonym,
      record_exists: true,
      earliest_observation: record.earliest_observation?.split('T')[0] ?? null,
      latest_observation: record.latest_observation?.split('T')[0] ?? null,
      observation_count_band: this.bandObservationCount(record.observation_count),
      campaign_membership: record.campaign_membership,
      score_suppressed,
      data_categories: record.data_categories,
      lawful_basis: 'legitimate_interest (Art. 6(1)(f))',
      retention_policy_url: 'https://dissipate.io/privacy/retention-policy',
    };
  }

  async submitObjection(dto: {
    request_type: string;
    contact_email: string;
    description: string;
    account_pseudonym?: string;
    privacy_notice_acknowledged: boolean;
  }) {
    const slaDeadline = new Date();
    slaDeadline.setDate(slaDeadline.getDate() + 30);

    const dsarCase = await this.db.createDsarCase({
      request_type: dto.request_type,
      contact_email: dto.contact_email,
      description: dto.description,
      account_pseudonym: dto.account_pseudonym,
      status: 'received',
      sla_deadline: slaDeadline.toISOString(),
    });

    if (dto.account_pseudonym) {
      await this.redis.set(
        `dsar:pending:${dto.account_pseudonym}`,
        dsarCase.dsar_case_id,
        DSAR_TTL_SECONDS
      );
    }

    await this.notifier.sendAcknowledgement(dto.contact_email, {
      dsar_case_id: dsarCase.dsar_case_id,
      case_reference: dsarCase.case_reference,
      sla_deadline: dsarCase.sla_deadline,
    });

    return {
      dsar_case_id: dsarCase.dsar_case_id,
      status: 'received' as const,
      sla_deadline: dsarCase.sla_deadline,
      sla_extension_available: true,
      case_reference: dsarCase.case_reference,
      next_steps: 'A Dissipate analyst will review your objection within 30 days.',
      supervisory_authority_info: 'ICO (UK): https://ico.org.uk',
    };
  }
}
```

```typescript
// apps/api/src/app/modules/privacy/dto/privacy-objection.dto.ts
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsTrue,
  MaxLength,
  MinLength,
} from 'class-validator';
export class PrivacyObjectionDto {
  @IsEnum(['art21_objection', 'art22_objection', 'erasure_request', 'access_request'])
  request_type: string;
  @IsEmail() contact_email: string;
  @IsString() @MinLength(10) @MaxLength(5000) description: string;
  @IsOptional() @IsString() account_pseudonym?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) platform_usernames?: string[];
  @IsBoolean()
  @IsTrue({ message: 'Privacy notice acknowledgement is required' })
  privacy_notice_acknowledged: boolean;
}
```

```typescript
// apps/api/src/app/modules/privacy/privacy.controller.ts
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { PrivacyService } from './privacy.service';
import { PrivacyObjectionDto } from './dto/privacy-objection.dto';

@Controller({ path: 'privacy', version: '1' })
export class PrivacyController {
  constructor(private readonly privacyService: PrivacyService) {}

  @Post('objection')
  submitObjection(@Body() dto: PrivacyObjectionDto) {
    return this.privacyService.submitObjection(dto);
  }

  @Get('score-info/:pseudonym')
  getScoreInfo(@Param('pseudonym') pseudonym: string) {
    return this.privacyService.getScoreInfo(pseudonym);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/unit/privacy/privacy.service.spec.ts
```

Expected: All 9 tests PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/privacy/ tests/unit/privacy/privacy.service.spec.ts
git commit -m "feat(privacy): add GDPR Art.15 transparency endpoint with banded observation counts"
```

---

## Task 9: Platform config admin endpoints

**Files:**

- Create: `apps/api/src/app/modules/platform-config/platform-config.service.ts`
- Create: `apps/api/src/app/modules/platform-config/platform-config.controller.ts`
- Create: `tests/unit/platform-config/platform-config.service.spec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/unit/platform-config/platform-config.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { PlatformConfigService } from '../../../apps/api/src/app/modules/platform-config/platform-config.service';

const mockDb = {
  findCurrentConfig: vi.fn(),
  saveConfig: vi.fn(),
};
const mockGateway = { broadcastConfigPush: vi.fn() };

describe('PlatformConfigService', () => {
  let service: PlatformConfigService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PlatformConfigService(mockDb as any, mockGateway as any);
  });

  it('returns current config for a platform', async () => {
    mockDb.findCurrentConfig.mockResolvedValue({
      platform: 'twitter',
      version: '2.3.1',
      selectors: { post: '.tweet' },
      updated_at: '2026-05-01',
    });
    const result = await service.getCurrentConfig('twitter');
    expect(result.platform).toBe('twitter');
    expect(result.selectors).toBeDefined();
  });

  it('throws NotFoundException when platform has no config', async () => {
    mockDb.findCurrentConfig.mockResolvedValue(null);
    await expect(service.getCurrentConfig('mastodon')).rejects.toThrow(NotFoundException);
  });

  it('saves config and broadcasts config_push to connected extensions', async () => {
    const config = { platform: 'twitter', version: '2.4.0', selectors: { post: '.tweet-v2' } };
    mockDb.saveConfig.mockResolvedValue({ ...config, updated_at: '2026-05-17T00:00:00Z' });
    await service.saveConfig(config);
    expect(mockGateway.broadcastConfigPush).toHaveBeenCalledWith('twitter', expect.any(Object));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/unit/platform-config/platform-config.service.spec.ts
```

Expected: FAIL — module not found

- [ ] **Step 3: Implement service and controller**

```typescript
// apps/api/src/app/modules/platform-config/platform-config.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';

@Injectable()
export class PlatformConfigService {
  constructor(
    private readonly db: any,
    private readonly gateway: any
  ) {}

  async getCurrentConfig(platform: string) {
    const config = await this.db.findCurrentConfig(platform);
    if (!config) throw new NotFoundException(`No config found for platform '${platform}'`);
    return config;
  }

  async saveConfig(dto: { platform: string; version: string; selectors: Record<string, string> }) {
    const saved = await this.db.saveConfig(dto);
    await this.gateway.broadcastConfigPush(dto.platform, saved);
    return saved;
  }
}
```

```typescript
// apps/api/src/app/modules/platform-config/platform-config.controller.ts
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiKeyGuard } from '../../../../../libs/common/guards/api-key.guard';
import { JwtAuthGuard } from '../../../../../libs/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../../libs/common/guards/roles.guard';
import { Roles } from '../../../../../libs/common/decorators/roles.decorator';
import { PlatformConfigService } from './platform-config.service';

@Controller({ path: 'platform-configs', version: '1' })
export class PlatformConfigController {
  constructor(private readonly configService: PlatformConfigService) {}

  @Get(':platform/current')
  @UseGuards(ApiKeyGuard, RolesGuard)
  @Roles('collector', 'analyst', 'guardian', 'staff')
  getCurrentConfig(@Param('platform') platform: string) {
    return this.configService.getCurrentConfig(platform);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('staff')
  saveConfig(
    @Body() dto: { platform: string; version: string; selectors: Record<string, string> }
  ) {
    return this.configService.saveConfig(dto);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/unit/platform-config/platform-config.service.spec.ts
```

Expected: All 3 tests PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/platform-config/ tests/unit/platform-config/platform-config.service.spec.ts
git commit -m "feat(platform-config): add GET/POST platform config endpoints with WebSocket broadcast"
```

---

## Task 10: RFC 9457 GlobalExceptionFilter

**Files:**

- Create: `libs/common/filters/http-exception.filter.ts`
- Create: `tests/unit/filters/http-exception.filter.spec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/unit/filters/http-exception.filter.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { GlobalExceptionFilter } from '../../../libs/common/filters/http-exception.filter';

function makeHost(url = '/v1/test') {
  const send = vi.fn();
  const header = vi.fn().mockReturnThis();
  const status = vi.fn().mockReturnThis();
  const response = { status, header, send };
  const request = { headers: {}, url };
  return {
    send,
    header,
    status,
    response,
    request,
    host: {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as any,
  };
}

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;
  const mockLogger = { error: vi.fn(), warn: vi.fn() };
  const mockConfig = { get: vi.fn().mockReturnValue('production') };

  beforeEach(() => {
    vi.clearAllMocks();
    filter = new GlobalExceptionFilter(mockLogger as any, mockConfig as any);
  });

  it('maps HttpException to RFC 9457 Problem Detail', () => {
    const { host, send, status, header } = makeHost();
    filter.catch(new NotFoundException('Campaign not found'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(header).toHaveBeenCalledWith('Content-Type', 'application/problem+json');
    const body = send.mock.calls[0][0];
    expect(body).toMatchObject({
      type: expect.stringContaining('urn:dissipate:error:'),
      title: expect.any(String),
      status: 404,
      detail: expect.any(String),
      instance: '/v1/test',
      traceCode: expect.stringMatching(/^ERR_/),
      requestId: expect.any(String),
      timestamp: expect.any(String),
    });
  });

  it('maps unknown errors to 500 without internal details in production', () => {
    const { host, send, status } = makeHost();
    filter.catch(new Error('DB connection lost'), host);

    expect(status).toHaveBeenCalledWith(500);
    const body = send.mock.calls[0][0];
    expect(body.status).toBe(500);
    expect(body.debugInformation).toBeNull(); // production — no stack trace
    expect(body.detail).toBe('An unexpected error occurred'); // no internal details
  });

  it('includes debugInformation in non-production env', () => {
    mockConfig.get.mockReturnValue('development');
    filter = new GlobalExceptionFilter(mockLogger as any, mockConfig as any);
    const { host, send } = makeHost();
    filter.catch(new Error('debug error'), host);
    const body = send.mock.calls[0][0];
    expect(body.debugInformation).not.toBeNull();
  });

  it('uses X-Request-ID header when present', () => {
    const { host, send, request } = makeHost();
    (request as any).headers['x-request-id'] = 'req-abc-123';
    filter.catch(new NotFoundException('Not found'), host);
    const body = send.mock.calls[0][0];
    expect(body.requestId).toBe('req-abc-123');
  });

  it('generates URN type from error code', () => {
    const { host, send } = makeHost();
    filter.catch(new HttpException('Conflict', HttpStatus.CONFLICT), host);
    const body = send.mock.calls[0][0];
    expect(body.type).toMatch(/^urn:dissipate:error:/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/unit/filters/http-exception.filter.spec.ts
```

Expected: FAIL — module not found

- [ ] **Step 3: Implement the GlobalExceptionFilter**

```typescript
// libs/common/filters/http-exception.filter.ts
import * as crypto from 'crypto';
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';

export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  traceCode: string;
  requestId: string;
  timestamp: string;
  debugInformation: { name: string; stack: string[] | undefined } | null;
}

@Catch()
@Injectable()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(
    private readonly logger: Logger,
    private readonly configService: ConfigService
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<any>();
    const request = ctx.getRequest<any>();

    const requestId = (request.headers?.['x-request-id'] as string) ?? uuidv4();
    const correlationId = request.headers?.['x-correlation-id'] as string;

    let statusCode: number;
    let errorCode: string;
    let title: string;
    let detail: string;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      errorCode = HttpStatus[statusCode] ?? 'HTTP_ERROR';
      title = exception.message;
      detail = exception.message;
    } else {
      statusCode = 500;
      errorCode = 'INTERNAL_SERVER_ERROR';
      title = 'Internal Server Error';
      detail = 'An unexpected error occurred';
      this.logger.error('Unhandled exception', { exception, requestId, correlationId });
    }

    const traceCode = `ERR_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const body: ProblemDetail = {
      type: `urn:dissipate:error:${errorCode.toLowerCase().replace(/_/g, '-')}`,
      title,
      status: statusCode,
      detail,
      instance: request.url,
      traceCode,
      requestId,
      timestamp: new Date().toISOString(),
      debugInformation:
        this.configService.get('NODE_ENV') !== 'production' ? this.buildDebugInfo(exception) : null,
    };

    response
      .status(statusCode)
      .header('Content-Type', 'application/problem+json')
      .header('X-Request-ID', requestId)
      .send(body);
  }

  private buildDebugInfo(exception: unknown): { name: string; stack: string[] | undefined } | null {
    if (!(exception instanceof Error)) return null;
    return { name: exception.name, stack: exception.stack?.split('\n').slice(0, 10) };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/unit/filters/http-exception.filter.spec.ts
```

Expected: All 5 tests PASS

- [ ] **Step 5: Register filter globally and commit**

In `apps/api/src/main.ts` (or app module), register the filter:

```typescript
// apps/api/src/main.ts (relevant addition)
app.useGlobalFilters(new GlobalExceptionFilter(app.get(Logger), app.get(ConfigService)));
```

```bash
git add libs/common/filters/http-exception.filter.ts \
  tests/unit/filters/http-exception.filter.spec.ts \
  apps/api/src/main.ts
git commit -m "feat(errors): add RFC 9457 GlobalExceptionFilter with Problem Details format"
```

---

## Final Check: Run all unit tests

- [ ] **Run full test suite**

```bash
npx vitest run tests/unit/
```

Expected: All tests PASS with no failures

- [ ] **Verify no pseudonym leakage (privacy invariant)**

```bash
npx vitest run tests/unit/stix/stix-exporter.service.spec.ts \
  tests/unit/privacy/privacy.service.spec.ts
```

Expected: Pseudonym tests PASS — `x_dissipate_account_pseudonyms` absent, counts banded

- [ ] **Commit final**

```bash
git add .
git commit -m "chore(api-auth): finalize API & authentication layer implementation"
```
