# Component Spec: API & Authentication Layer

**Date**: 2026-05-17
**Version**: 1.0
**Status**: Draft
**Component**: `apps/api` (NestJS HTTP + WebSocket server)

---

## Table of Contents

1. [Purpose & Responsibilities](#1-purpose--responsibilities)
2. [Authentication Model](#2-authentication-model)
3. [Authorization & Role Model](#3-authorization--role-model)
4. [Rate Limiting](#4-rate-limiting)
5. [API Versioning Strategy](#5-api-versioning-strategy)
6. [Full Endpoint Inventory](#6-full-endpoint-inventory)
7. [STIX/TAXII Export](#7-stixtaxii-export)
8. [License Key Security](#8-license-key-security)
9. [GDPR Data Subject Rights Endpoints](#9-gdpr-data-subject-rights-endpoints)
10. [Error Response Format](#10-error-response-format)
11. [Testing](#11-testing)
12. [Dependencies](#12-dependencies)

---

## 1. Purpose & Responsibilities

The API layer is the sole HTTP and WebSocket entry point for all external clients. It is responsible for:

- **Authentication**: validating identity tokens (API keys, JWTs) before any request reaches a domain module.
- **Authorization**: enforcing role and tier-based access control via NestJS Guards and the `@Roles()` decorator.
- **Rate limiting**: enforcing per-tier and per-route request budgets via `@nestjs/throttler`.
- **Input validation**: running `class-validator` / `class-transformer` DTOs through NestJS `ValidationPipe` before business logic is touched.
- **Request routing**: dispatching validated, authenticated requests to the correct feature module controller.
- **Observability instrumentation**: attaching `X-Request-ID`, `X-Correlation-ID`, and OpenTelemetry span context before forwarding.
- **Error normalization**: catching all exceptions through `GlobalExceptionFilter` and emitting RFC 9457 `application/problem+json` envelopes.

**The API layer does NOT contain business logic.** Scoring, campaign state transitions, deduplication, LLM enrichment, and graph analysis all live in domain services or RabbitMQ workers. Controllers call domain services directly for read operations, and publish RabbitMQ messages for write operations that trigger pipeline processing.

### Monorepo placement

```
apps/
  api/                # This component — NestJS HTTP + WebSocket server
  worker/             # Separate deployable — pure @nestjs/microservices, no HTTP
libs/
  common/             # Guards, interceptors, filters, decorators (shared)
  domain/             # Shared DTOs, entities, enums, value objects
  queues/             # RabbitMQ topology constants and message schemas
  config/             # Zod-validated ConfigModule setup
```

---

## 2. Authentication Model

### 2.1 Collector API Key

Used by browser extension collectors (Tier 2/3) to authenticate observation submission and score pushback requests.

#### Storage

The plaintext key is shown exactly once at account creation and never stored. The database stores only the SHA-256 hash of the key. Comparison is performed using a constant-time equality function to prevent timing attacks.

```typescript
// libs/common/guards/api-key.guard.ts

import * as crypto from 'crypto';

export interface CollectorApiKeyPayload {
  collectorId: string;
  tier: 'free' | 'pro' | 'analyst' | 'enterprise';
  deviceFingerprint: string | null;
  rateLimit: TierRateLimit;
}

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly apiKeyRepository: ApiKeyRepository,
    private readonly redis: RedisService,
    private readonly logger: Logger
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();

    // Accept Authorization: Bearer {key} OR X-API-Key: {key}
    const rawKey = this.extractKey(request);
    if (!rawKey) throw new UnauthorizedException('API key required');

    if (!rawKey?.startsWith('dsp_col_')) {
      throw new UnauthorizedException('Invalid key namespace');
    }

    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    // Cache-aside: check Redis before hitting PostgreSQL
    const cached = await this.redis.get<CollectorApiKeyPayload>(`apikey:${keyHash}`);
    if (cached) {
      if (cached === null) throw new UnauthorizedException('Invalid API key');
      this.attachPayload(request, cached);
      return true;
    }

    const record = await this.apiKeyRepository.findByHash(keyHash);
    if (!record || record.revokedAt !== null) {
      // Cache negative result: positive cache: 300s (revocation propagation window); negative cache: 60s
      await this.redis.set(`apikey:${keyHash}`, null, 60);
      throw new UnauthorizedException('Invalid or revoked API key');
    }

    // Constant-time check already done by hash equality above.
    // Additional device fingerprint check for per-device binding.
    const incomingFingerprint = request.headers['x-device-fingerprint'] as string | undefined;
    await this.enforceDeviceBinding(record, incomingFingerprint);

    const payload: CollectorApiKeyPayload = {
      collectorId: record.collectorId,
      tier: record.tier,
      deviceFingerprint: record.deviceFingerprint,
      rateLimit: TIER_RATE_LIMITS[record.tier],
    };

    // Cache positive result; TTL matches revocation propagation window (5 min)
    await this.redis.set(`apikey:${keyHash}`, payload, 300);
    this.attachPayload(request, payload);
    return true;
  }

  private extractKey(req: FastifyRequest): string | null {
    const authHeader = req.headers['authorization'];
    if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7);
    return (req.headers['x-api-key'] as string) ?? null;
  }

  private attachPayload(req: FastifyRequest, payload: CollectorApiKeyPayload): void {
    (req as any).collectorPayload = payload;
  }

  private async enforceDeviceBinding(
    record: ApiKeyRecord,
    incomingFingerprint: string | undefined
  ): Promise<void> {
    if (!record.deviceFingerprint && incomingFingerprint) {
      // First use — bind to this device
      await this.apiKeyRepository.bindDevice(record.id, incomingFingerprint);
      return;
    }
    if (record.deviceFingerprint && record.deviceFingerprint !== incomingFingerprint) {
      await this.apiKeyRepository.recordFingerprintMismatch(record.id, incomingFingerprint);
      // Auto-suspend after 3 distinct fingerprints within 1 hour (checked async)
    }
  }
}
```

#### Key format

```
dsp_col_{base62(32 random bytes)}
```

Example: `dsp_col_4bK7mNpQrsTuVwXyZaBcDeFg8hJkLmNp`

The `dsp_col_` prefix allows secret scanning tools (GitHub Advanced Security, truffleHog) to detect accidental commits.

#### Transmission

```
Authorization: Bearer dsp_col_4bK7mNpQrsTuVwXyZaBcDeFg8hJkLmNp
```

The `X-API-Key` header is also accepted for backward compatibility and WebSocket handshakes.

---

### 2.2 Analyst JWT

Used by analyst dashboard users to authenticate session-based access.

#### Token structure

- **Access token**: RS256 signed, 15-minute lifetime.
- **Refresh token**: RS256 signed, 7-day lifetime, stored as an `HttpOnly; Secure; SameSite=Strict` cookie and in the `refresh_tokens` database table.

Trust score bands are assigned at JWT issuance time based on the numeric trust score. The numeric score is not included in the JWT; only the band is. Band thresholds:

```
Band A: score ≥ 0.90  — highly trustworthy
Band B: 0.70 ≤ score < 0.90  — trustworthy
Band C: 0.50 ≤ score < 0.70  — uncertain
Band D: score < 0.50  — low trust / likely inauthentic
```

```typescript
// libs/domain/auth/jwt-payload.interface.ts

export interface JwtAccessPayload {
  sub: string; // analyst user UUID
  role: AnalystRole; // 'analyst' | 'guardian' | 'staff'
  trust_score_band: 'A' | 'B' | 'C' | 'D'; // reviewer trust band
  iat: number;
  exp: number;
  jti: string; // JWT ID — used for revocation checks
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string; // must match refresh_tokens.token_id in DB
  iat: number;
  exp: number;
}

export type AnalystRole = 'analyst' | 'guardian' | 'staff';
```

#### Guard implementation

```typescript
// libs/common/guards/jwt-auth.guard.ts

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenRevocationService: TokenRevocationService
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Run passport-jwt validation (signature, expiry, issuer)
    const isValid = await super.canActivate(context);
    if (!isValid) return false;

    // Check revocation list (covers logout and password change events)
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

#### Passport strategy

```typescript
// apps/api/src/app/modules/auth/strategies/jwt.strategy.ts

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
    return payload; // attaches to request.user
  }
}
```

#### Refresh token strategy

```typescript
// apps/api/src/app/modules/auth/strategies/jwt-refresh.strategy.ts

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: FastifyRequest) => req.cookies?.refresh_token ?? null,
      ]),
      ignoreExpiration: false,
      algorithms: ['RS256'],
      secretOrKey: configService.get<string>('JWT_PUBLIC_KEY'),
      passReqToCallback: true,
    });
  }

  async validate(req: FastifyRequest, payload: JwtRefreshPayload): Promise<JwtRefreshPayload> {
    const tokenCookie = req.cookies?.refresh_token;
    const record = await this.refreshTokenRepository.findByTokenId(payload.jti);
    if (!record || record.revokedAt !== null) {
      throw new UnauthorizedException('Refresh token revoked');
    }
    return payload;
  }
}
```

---

### 2.3 Enterprise API Key

Used by enterprise subscribers for read-only access to campaign intelligence and STIX/TAXII feeds.

#### Key format

```
dsp_ent_{base62(32 random bytes)}
```

The `dsp_ent_` prefix creates a distinct namespace, allowing the ingestion guard and enterprise guard to fail fast on wrongly-namespaced keys without a DB lookup.

```typescript
// libs/common/guards/enterprise-api-key.guard.ts

export interface EnterpriseApiKeyPayload {
  subscriberId: string;
  tier: 'enterprise';
  scopes: EnterpriseScope[]; // e.g. ['campaigns:read', 'stix:read', 'taxii:read']
  rateLimit: EnterpriseRateLimit;
  dataAgreementVersion: string; // must match current ToS version
}

export type EnterpriseScope = 'campaigns:read' | 'stix:read' | 'taxii:read' | 'indicators:read';

@Injectable()
export class EnterpriseApiKeyGuard implements CanActivate {
  constructor(
    private readonly enterpriseKeyRepository: EnterpriseKeyRepository,
    private readonly redis: RedisService,
    private readonly logger: Logger
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const rawKey = this.extractKey(request);

    if (!rawKey?.startsWith('dsp_ent_')) {
      throw new UnauthorizedException('Enterprise API key required');
    }

    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const cached = await this.redis.get<EnterpriseApiKeyPayload>(`entkey:${keyHash}`);
    if (cached) {
      this.attachPayload(request, cached);
      return true;
    }

    const record = await this.enterpriseKeyRepository.findByHash(keyHash);
    if (!record || record.revokedAt !== null) {
      await this.redis.set(`entkey:${keyHash}`, null, 60);
      throw new UnauthorizedException('Invalid or revoked enterprise API key');
    }

    if (record.dataAgreementVersion !== CURRENT_DATA_AGREEMENT_VERSION) {
      throw new ForbiddenException('Data processing agreement must be re-accepted');
    }

    const payload: EnterpriseApiKeyPayload = {
      subscriberId: record.subscriberId,
      tier: 'enterprise',
      scopes: record.scopes,
      rateLimit: ENTERPRISE_RATE_LIMITS[record.planTier],
      dataAgreementVersion: record.dataAgreementVersion,
    };

    await this.redis.set(`entkey:${keyHash}`, payload, 300);
    this.attachPayload(request, payload);
    return true;
  }

  private extractKey(req: FastifyRequest): string | null {
    const authHeader = req.headers['authorization'];
    if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7);
    return (req.headers['x-api-key'] as string) ?? null;
  }

  private attachPayload(req: FastifyRequest, payload: EnterpriseApiKeyPayload): void {
    (req as any).enterprisePayload = payload;
  }
}
```

---

## 3. Authorization & Role Model

### 3.1 Role definitions

| Role         | Who                                | Permissions                                                                                                                 |
| ------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `collector`  | Browser extension users (Tier 2/3) | Submit observations, view own trust score, request own data deletion                                                        |
| `analyst`    | Dashboard analysts                 | All collector permissions + read campaigns, confirm/dispute campaigns, view evidence chains, generate permalinks            |
| `guardian`   | Elevated dashboard users           | All analyst permissions + retract campaigns, cast Guardian vote, escalate to staff                                          |
| `staff`      | Dissipate team members             | All guardian permissions + staff arbitration of disputed campaigns, access immutable audit trail, manage collector accounts |
| `enterprise` | Enterprise API subscribers         | Read-only campaign intelligence, STIX bundle export, TAXII polling; no dashboard access                                     |

Roles are not additive at the DB level — each user has exactly one role. The permission model above describes the capability ceiling for each role; specific route restrictions are enforced via `@Roles()` on each controller method.

### 3.2 @Roles() decorator

```typescript
// libs/common/decorators/roles.decorator.ts

import { SetMetadata } from '@nestjs/common';

export type DissipateRole = 'collector' | 'analyst' | 'guardian' | 'staff' | 'enterprise';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: DissipateRole[]) => SetMetadata(ROLES_KEY, roles);
```

### 3.3 RolesGuard

```typescript
// libs/common/guards/roles.guard.ts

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
    // JWT-authenticated analysts: role from token payload
    if (request.user?.role) return request.user.role as DissipateRole;
    // Enterprise API key: role is always 'enterprise'
    if (request.enterprisePayload) return 'enterprise';
    // Collector API key: role is always 'collector'
    if (request.collectorPayload) return 'collector';
    return null;
  }
}
```

### 3.4 Guard ordering

Guards execute in declaration order. The correct order for routes that require both auth and role checking is:

```typescript
// On a route requiring JWT analyst role
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('analyst', 'guardian', 'staff')

// On a route requiring enterprise API key
@UseGuards(EnterpriseApiKeyGuard, RolesGuard)
@Roles('enterprise')

// On a route requiring collector API key
@UseGuards(ApiKeyGuard, TierAwareThrottlerGuard, RolesGuard)
@Roles('collector', 'analyst', 'guardian', 'staff')
```

The global `APP_GUARD` registration is **not** used for auth guards to preserve the ability to apply different guard chains per route family. `TierAwareThrottlerGuard` is registered globally but skips routes decorated with `@SkipThrottle()`.

---

## 4. Rate Limiting

### 4.1 Tier-aware throttler

Rate limits are enforced per API key, not per IP. The throttle tracker key is the API key hash, ensuring limits are consistent across load-balanced pods.

```typescript
// libs/common/guards/tier-aware-throttler.guard.ts

@Injectable()
export class TierAwareThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: FastifyRequest): Promise<string> {
    // Use the collector API key hash as the tracker key
    const rawKey =
      (req.headers['authorization'] as string)?.replace('Bearer ', '') ??
      (req.headers['x-api-key'] as string);
    if (!rawKey) return req.ip; // fallback for unauthenticated routes
    return crypto.createHash('sha256').update(rawKey).digest('hex');
  }

  protected getThrottlerConfig(context: ExecutionContext): ThrottlerConfig[] {
    const req = context.switchToHttp().getRequest<any>();
    const tier = req.collectorPayload?.tier ?? req.enterprisePayload?.tier ?? 'free';

    switch (tier) {
      case 'free':
        return [{ name: 'free', ttl: 1000, limit: 1 }];
      case 'pro':
        return [{ name: 'pro', ttl: 1000, limit: 10 }];
      case 'analyst':
        return [{ name: 'analyst', ttl: 1000, limit: 50 }];
      case 'enterprise':
        return [{ name: 'enterprise', ttl: 1000, limit: 1000 }];
      default:
        return [{ name: 'default', ttl: 1000, limit: 1 }];
    }
  }
}
```

### 4.2 Per-route rate limit table

| Endpoint                                              | Applies to               | Limit                                           | Window     | Notes                                                              |
| ----------------------------------------------------- | ------------------------ | ----------------------------------------------- | ---------- | ------------------------------------------------------------------ |
| `POST /v1/observations/batch`                         | All collector tiers      | free: 1 req/s; pro: 10 req/s; analyst: 50 req/s | 1 second   | Batch size also capped: free 50 obs, pro 500 obs, analyst 5000 obs |
| `POST /v1/observations/tier3-signal`                  | Tier 3 collectors        | 1 req/5 min                                     | 5 minutes  | Aggregate-only batches; lower frequency enforced                   |
| `GET /v1/collector/trust-score`                       | All collector tiers      | free: 60 req/hr; pro: 600 req/hr                | 1 hour     | Score reads; cached in Redis (60s TTL)                             |
| `DELETE /v1/collector/data`                           | All collector tiers      | 1 req/24 hr                                     | 24 hours   | GDPR erasure; prevent abuse of deletion pipeline                   |
| `GET /v1/campaigns`                                   | analyst, guardian, staff | 600 req/hr                                      | 1 hour     | Dashboard list; paginated                                          |
| `GET /v1/campaigns/:id`                               | analyst, guardian, staff | 600 req/hr                                      | 1 hour     | Single campaign detail                                             |
| `POST /v1/campaigns/:id/confirm`                      | analyst, guardian, staff | 30 req/hr                                       | 1 hour     | State transition; debounced to prevent duplicate confirms          |
| `POST /v1/campaigns/:id/dispute`                      | analyst, guardian, staff | 30 req/hr                                       | 1 hour     | State transition                                                   |
| `POST /v1/campaigns/:id/retract`                      | guardian, staff          | 10 req/hr                                       | 1 hour     | Retract is higher-impact; tighter limit                            |
| `POST /v1/guardian/vote`                              | guardian, staff          | 60 req/hr                                       | 1 hour     | Vote actions                                                       |
| `POST /v1/guardian/escalate`                          | guardian, staff          | 10 req/hr                                       | 1 hour     | Escalation to staff is a rare operation                            |
| `GET /v1/enterprise/campaigns`                        | enterprise               | 3,600 req/hr                                    | 1 hour     | Paginated list; enterprise quotas are daily-allocated              |
| `GET /v1/enterprise/campaigns/:id/stix`               | enterprise               | 600 req/hr                                      | 1 hour     | Per-campaign STIX bundle generation                                |
| `GET /v1/enterprise/taxii/collections`                | enterprise               | TAXII 2.1 polling                               | 5 minutes  | Clients should poll no faster than every 5 minutes                 |
| `GET /taxii2/roots/dissipate/collections/:id/objects` | enterprise               | 12 req/hr                                       | 1 hour     | Standard TAXII polling interval                                    |
| `POST /v1/privacy/objection`                          | Unauthenticated public   | 5 req/hr per IP                                 | 1 hour     | DSAR intake; strict limit to prevent flooding                      |
| `GET /v1/privacy/score-info/:account_pseudonym`       | Unauthenticated public   | 3 req/hr per IP                                 | 1 hour     | Art. 15 transparency; key is account pseudonym                     |
| `POST /v1/auth/login`                                 | Unauthenticated          | 10 req/15 min per IP                            | 15 minutes | Brute-force protection; exponential backoff on repeated failure    |
| `POST /v1/auth/logout`                                | Authenticated (JWT)      | 20/min per IP                                   | N/A        | Prevent logout flooding                                            |
| `POST /v1/auth/refresh`                               | Authenticated (cookie)   | 60 req/hr                                       | 1 hour     | Token refresh                                                      |

Rate limit exceeded responses use HTTP 429 with a `Retry-After` header (seconds until window resets) and a `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` header set.

---

## 5. API Versioning Strategy

### 5.1 Versioning type

URI path versioning via `VersioningType.URI`:

```typescript
// apps/api/src/main.ts
app.enableVersioning({
  type: VersioningType.URI,
  defaultVersion: '1',
  prefix: 'v',
});
```

All endpoints are prefixed `/v1/`. The version is part of the URL path, not a header or query parameter, to maximize cacheability and clarity in logs.

### 5.2 Introducing breaking changes

A breaking change is defined as any of:

- Removing a field from a response DTO
- Renaming a field in a request or response DTO
- Changing the type of a field
- Removing an endpoint
- Changing authentication requirements for an endpoint
- Changing the semantics of an existing field

Non-breaking additions (new optional response fields, new optional query parameters) do not require a version increment.

When a breaking change is required:

1. Implement the new behavior under `/v2/` while leaving `/v1/` unchanged.
2. Deploy both versions simultaneously.
3. Notify all registered API consumers via the developer portal and email.
4. Begin the sunset clock (see §5.3).

### 5.3 Sunset policy

| Phase          | Duration                       | Behavior                                                                                                                                            |
| -------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dual-serve** | 0–6 months after `/v2/` launch | Both `/v1/` and `/v2/` fully operational. `/v1/` responses include `Deprecation: true` and `Sunset: {date}` HTTP headers.                           |
| **Degraded**   | 6–9 months                     | `/v1/` responds with HTTP 299 Warning header on every response: `299 - "This version is deprecated and will be removed on {date}. Migrate to /v2/"` |
| **Sunset**     | Month 9                        | `/v1/` returns HTTP 410 Gone with a pointer to the migration guide.                                                                                 |

Enterprise contracts may negotiate extended support windows beyond the standard 9-month sunset.

TAXII 2.1 collection versioning follows the OASIS TAXII spec versioning model: the `api_version` field in the API root response advertises supported versions.

---

## 6. Full Endpoint Inventory

### 6.1 Collector API

These endpoints are consumed by the browser extension. Auth is Collector API Key (`Authorization: Bearer dsp_col_*` or `X-API-Key`).

---

#### POST /v1/observations/batch

Submit a batch of pseudonymized observations from a Tier 2 extension sync.

| Attribute         | Value                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------- |
| **Method**        | POST                                                                                         |
| **Path**          | `/v1/observations/batch`                                                                     |
| **Auth**          | Collector API Key                                                                            |
| **NestJS module** | `IngestionModule` — `IngestionController`                                                    |
| **Rate limit**    | free: 1 req/s, 50 obs/batch; pro: 10 req/s, 500 obs/batch; analyst: 50 req/s, 5000 obs/batch |

**Request DTO** (`BatchObservationDto`):

```typescript
export class BatchObservationDto {
  @IsString()
  @IsNotEmpty()
  idempotency_key: string; // Idempotency-Key header also accepted

  @IsEnum(PlatformType)
  platform: PlatformType;

  @IsEnum(['tier2'])
  tier: 'tier2';

  @ValidateNested({ each: true })
  @Type(() => ObservationDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  observations: ObservationDto[];

  @IsString()
  extension_version: string;

  @IsISO8601()
  submitted_at: string;
}

export class ObservationDto {
  @IsUUID() platform_post_id_hash: string; // HMAC-pseudonymized
  @IsUUID() platform_author_id_hash: string; // HMAC-pseudonymized
  @IsISO8601() observed_at: string;
  @IsEnum(ObsType) obs_type: ObsType;
  @IsString() @Length(64, 64) text_hash: string;
  @IsInt() @Min(0) text_length: number;
  @IsOptional() @IsString() text_excerpt: string | null;
  @IsString() language: string;
  // ... remaining fields per design spec §4.3
}
```

**Response DTO** (`BatchIngestResultDto`):

```typescript
export class BatchIngestResultDto {
  accepted: number;
  rejected: number;
  duplicate: number;
  batch_id: string; // UUID assigned to this batch event
  score_pushback: ScorePushbackPayload | null; // Optional: updated account detection scores
}

// Payload for the 'score_update' WebSocket event (server → extension)
interface ScorePushbackPayload {
  pushed_at: string; // ISO 8601 timestamp when batch was pushed
  scores: ScorePushbackItem[]; // One or more account score updates
}

interface ScorePushbackItem {
  account_pseudonym: string; // 64-char hex HMAC-SHA256
  automation_score: number; // Bot probability [0.0, 1.0]
  coordination_score: number; // CIB involvement probability [0.0, 1.0]
  model_version: string; // e.g. "ensemble-v1.2.0"
  updated_at: string; // ISO 8601 when scores last computed
}
```

**Idempotency**: The `Idempotency-Key` header (or `idempotency_key` body field) is stored in Redis with a 24-hour TTL. Duplicate submissions within 24 hours return the original response without reprocessing. Key must be a UUID v4 generated by the client.

**Processing flow**: Controller publishes to `ingest.raw` exchange with routing key `{platform}.tier2`. No synchronous processing beyond validation and deduplication check.

---

#### POST /v1/observations/tier3-signal

Submit aggregated signals from a Tier 3 (anonymous contribution) sync.

| Attribute         | Value                                     |
| ----------------- | ----------------------------------------- |
| **Method**        | POST                                      |
| **Path**          | `/v1/observations/tier3-signal`           |
| **Auth**          | Collector API Key                         |
| **NestJS module** | `IngestionModule` — `IngestionController` |
| **Rate limit**    | 1 req/5 min (all tiers)                   |

**Request DTO** (`Tier3SignalBatchDto`):

```typescript
export class Tier3SignalBatchDto {
  @IsEnum(['tier3'])
  tier: 'tier3';

  @IsEnum(PlatformType)
  platform: PlatformType;

  @IsInt()
  @Min(1)
  observation_count: number; // Count only — no individual observations

  @IsObject()
  aggregated_signals: AggregatedSignalsDto;

  @IsISO8601() window_start: string;
  @IsISO8601() window_end: string;
  @IsString() extension_version: string;
}

export class AggregatedSignalsDto {
  co_timing_events: number;
  co_url_events: number;
  co_text_hash_events: number;
  narrative_vector_centroid: number[]; // Aggregate embedding, not per-post
  hashtag_frequency: Record<string, number>;
}
```

**Response DTO** (`Tier3IngestResultDto`):

```typescript
export class Tier3IngestResultDto {
  accepted: boolean;
  batch_id: string;
}
```

---

#### GET /v1/collector/trust-score

Returns the current trust score for the authenticated collector's account pseudonym.

| Attribute         | Value                                     |
| ----------------- | ----------------------------------------- |
| **Method**        | GET                                       |
| **Path**          | `/v1/collector/trust-score`               |
| **Auth**          | Collector API Key                         |
| **NestJS module** | `IngestionModule` — `CollectorController` |
| **Rate limit**    | free: 60 req/hr; pro: 600 req/hr          |

**Response DTO** (`TrustScoreResponseDto`):

```typescript
export class TrustScoreResponseDto {
  account_pseudonym: string;
  trust_score: number; // 0.0–1.0
  score_band: 'A' | 'B' | 'C' | 'D';
  components: {
    consistency: number;
    volume: number;
    validation_rate: number;
    age: number;
  };
  updated_at: string;
  next_update_estimate: string;
}
```

Result is served from Redis cache (60-second TTL). Cache miss triggers a synchronous DB read from the materialized `collector_trust_scores` view.

---

#### DELETE /v1/collector/data

Initiates GDPR erasure for the authenticated collector's own data. Logs the request and triggers the deletion cascade defined in design spec §6.9 and §9.10.

| Attribute         | Value                                     |
| ----------------- | ----------------------------------------- |
| **Method**        | DELETE                                    |
| **Path**          | `/v1/collector/data`                      |
| **Auth**          | Collector API Key                         |
| **NestJS module** | `IngestionModule` — `CollectorController` |
| **Rate limit**    | 1 req/24 hr                               |

**Request body**: None required. The collector identity is derived from the API key.

**Response DTO** (`ErasureRequestResponseDto`):

```typescript
export class ErasureRequestResponseDto {
  dsar_case_id: string; // UUID of the DSAR case created
  status: 'accepted';
  sla_deadline: string; // ISO 8601 — 30 calendar days from request
  message: string; // Human-readable confirmation
}
```

The controller publishes a `dsar.erasure.requested` event to the `dsar` RabbitMQ exchange. The deletion cascade is handled asynchronously by the DSAR worker. The endpoint does not block on cascade completion.

---

### 6.2 Analyst API

These endpoints are consumed by the analyst dashboard. Auth is JWT access token in `Authorization: Bearer {jwt}` header. Refresh token is transmitted via `HttpOnly` cookie only.

---

#### POST /v1/auth/login

Authenticates an analyst with email/password credentials. Returns an access token and sets the refresh token cookie.

| Attribute         | Value                           |
| ----------------- | ------------------------------- |
| **Method**        | POST                            |
| **Path**          | `/v1/auth/login`                |
| **Auth**          | None (public)                   |
| **NestJS module** | `AuthModule` — `AuthController` |
| **Rate limit**    | 10 req/15 min per IP            |

**Request DTO** (`LoginDto`):

```typescript
export class LoginDto {
  @IsEmail() email: string;
  @IsString() @MinLength(12) password: string;
}
```

**Response DTO** (`LoginResponseDto`):

```typescript
export class LoginResponseDto {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number; // seconds (900 = 15 min)
  role: AnalystRole;
  // Refresh token is set as HttpOnly Secure SameSite=Strict cookie, not in body
}
```

Password comparison uses `bcrypt` with cost factor 12. Failed logins are counted per email; after 5 consecutive failures within 15 minutes, the account is soft-locked and an unlock email is sent.

---

#### POST /v1/auth/refresh

Exchanges a valid refresh token cookie for a new access token. Issues a new refresh token (token rotation).

| Attribute         | Value                           |
| ----------------- | ------------------------------- |
| **Method**        | POST                            |
| **Path**          | `/v1/auth/refresh`              |
| **Auth**          | HttpOnly refresh token cookie   |
| **NestJS module** | `AuthModule` — `AuthController` |
| **Rate limit**    | 60 req/hr                       |

**Request body**: Empty. Refresh token is read from the cookie.

**Response DTO** (`TokenRefreshResponseDto`):

```typescript
export class TokenRefreshResponseDto {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  // New refresh token set in cookie (old token invalidated)
}
```

Refresh token rotation: the old `jti` is immediately invalidated in the `refresh_tokens` table. If the old token is presented again after rotation (replay attack), all active sessions for that user are revoked.

---

#### POST /v1/auth/logout

Revokes the current access token and refresh token.

| Attribute         | Value                           |
| ----------------- | ------------------------------- |
| **Method**        | POST                            |
| **Path**          | `/v1/auth/logout`               |
| **Auth**          | JWT access token                |
| **NestJS module** | `AuthModule` — `AuthController` |

**Request body**: Empty.

**Response**: HTTP 204 No Content. Refresh token cookie cleared. `jti` added to revocation set in Redis (TTL = remaining access token lifetime).

---

#### GET /v1/campaigns

Returns a paginated list of campaigns. Supports filtering and sorting.

| Attribute         | Value                                    |
| ----------------- | ---------------------------------------- |
| **Method**        | GET                                      |
| **Path**          | `/v1/campaigns`                          |
| **Auth**          | JWT — analyst, guardian, staff           |
| **NestJS module** | `DashboardModule` — `CampaignController` |
| **Rate limit**    | 600 req/hr                               |

**Query parameters**:

```typescript
export class CampaignListQueryDto {
  @IsOptional() @IsEnum(CampaignStatus) status?: CampaignStatus;
  @IsOptional() @IsEnum(PlatformType) platform?: PlatformType;
  @IsOptional() @IsISO8601() created_after?: string;
  @IsOptional() @IsISO8601() created_before?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(1) min_confidence?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) page_size?: number; // default 20
  @IsOptional() @IsInt() @Min(1) page?: number; // default 1
  @IsOptional() @IsEnum(['confidence', 'created_at', 'updated_at']) sort_by?: string;
  @IsOptional() @IsEnum(['asc', 'desc']) sort_dir?: string;
}
```

**Response DTO** (`CampaignListResponseDto`):

```typescript
export class CampaignListResponseDto {
  campaign_id: string;
  name: string;
  status: CampaignStatus;
  confidence: number;
  platforms: PlatformType[];
  account_count: number;
  first_seen: string;
  last_seen: string;
  confirmed_at: string | null;
  confirmed_by: string | null; // analyst display name
}
```

Wrapped in pagination envelope: `{ data: CampaignListResponseDto[], meta: { total, page, page_size } }`.

---

#### GET /v1/campaigns/:id

Returns full detail for a single campaign.

| Attribute         | Value                                    |
| ----------------- | ---------------------------------------- |
| **Method**        | GET                                      |
| **Path**          | `/v1/campaigns/:id`                      |
| **Auth**          | JWT — analyst, guardian, staff           |
| **NestJS module** | `DashboardModule` — `CampaignController` |
| **Rate limit**    | 600 req/hr                               |

**Response DTO** (`CampaignDetailResponseDto`):

```typescript
export class CampaignDetailResponseDto {
  campaign_id: string;
  name: string;
  status: CampaignStatus;
  confidence: number;
  confidence_breakdown: {
    structural: number;
    temporal: number;
    content: number;
    behavioral: number;
  };
  platforms: PlatformType[];
  account_count: number;
  observation_count: number;
  first_seen: string;
  last_seen: string;
  narrative_summary: string; // LLM-generated; no raw post content
  evidence_chain_summary: string; // e.g. "47 co-link events, 12 burst windows"
  primary_narratives: string[];
  primary_hashtags: string[];
  coordination_types: CoordinationType[];
  mean_time_delta_s: number;
  state_history: CampaignStateEventDto[];
  confirmed_at: string | null;
  confirmed_by: string | null;
  permalink: string | null; // null if not yet confirmed
  human_review_status: 'pending' | 'confirmed' | 'disputed' | 'retracted';
}
```

---

#### POST /v1/campaigns/:id/confirm

Transitions a campaign from `under_review` to `confirmed`. Requires analyst role or above.

| Attribute         | Value                                    |
| ----------------- | ---------------------------------------- |
| **Method**        | POST                                     |
| **Path**          | `/v1/campaigns/:id/confirm`              |
| **Auth**          | JWT — analyst, guardian, staff           |
| **NestJS module** | `DashboardModule` — `CampaignController` |
| **Rate limit**    | 30 req/hr                                |

**Request DTO** (`CampaignConfirmDto`):

```typescript
export class CampaignConfirmDto {
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  review_notes: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supporting_evidence_ids?: string[];
}
```

**Response DTO** (`CampaignActionResponseDto`):

```typescript
export class CampaignActionResponseDto {
  campaign_id: string;
  new_status: CampaignStatus;
  transitioned_at: string;
  transitioned_by: string; // analyst display name
  permalink: string | null; // set on confirm if Pro/Analyst tier
}
```

**Side effects**: Publishes `campaign.confirmed` event to `alerts.trigger` exchange. This triggers score pushback to all collectors whose observations contributed to this campaign and triggers retraction webhooks if the campaign was previously in a disputed state.

---

#### POST /v1/campaigns/:id/dispute

Transitions a campaign to `disputed`. Marks associated bot scores for suppression in API responses.

| Attribute         | Value                                    |
| ----------------- | ---------------------------------------- |
| **Method**        | POST                                     |
| **Path**          | `/v1/campaigns/:id/dispute`              |
| **Auth**          | JWT — analyst, guardian, staff           |
| **NestJS module** | `DashboardModule` — `CampaignController` |
| **Rate limit**    | 30 req/hr                                |

**Request DTO** (`CampaignDisputeDto`):

```typescript
export class CampaignDisputeDto {
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  dispute_reason: string;

  @IsOptional()
  @IsString()
  dsar_case_id?: string; // Link to DSAR objection that triggered this dispute
}
```

**Response DTO**: `CampaignActionResponseDto` (same as confirm).

**Side effects**: Sets `score_suppressed = true` on associated `bot_score` records. Suppressed scores are excluded from all API responses, STIX exports, and TAXII feeds. Publishes `campaign.disputed` event to `alerts.trigger`; enterprise subscribers who received this campaign data receive a retraction webhook.

---

#### POST /v1/campaigns/:id/retract

Transitions a campaign to `retracted`. Guardian role or above required. This is the primary Art. 22 correction mechanism.

| Attribute         | Value                                    |
| ----------------- | ---------------------------------------- |
| **Method**        | POST                                     |
| **Path**          | `/v1/campaigns/:id/retract`              |
| **Auth**          | JWT — guardian, staff                    |
| **NestJS module** | `DashboardModule` — `CampaignController` |
| **Rate limit**    | 10 req/hr                                |

**Request DTO** (`CampaignRetractDto`):

```typescript
export class CampaignRetractDto {
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  retraction_reason: string;

  @IsOptional()
  @IsUUID()
  superseded_by_campaign_id?: string; // Link to replacement campaign if applicable

  @IsOptional()
  @IsUUID()
  dsar_case_id?: string; // Link to DSAR objection that triggered retraction
}
```

**Response DTO**: `CampaignActionResponseDto`.

**Side effects**: The permalink URL continues to serve a tombstone response (HTTP 200, not 404). The tombstone includes `retraction_reason`, `retracted_at`, and `superseded_by` (if applicable). Publishes `campaign.retracted` event; all enterprise subscribers who received this campaign receive a retraction webhook within 60 seconds.

---

#### GET /v1/campaigns/:id/permalink

Returns the signed permalink URL and snapshot metadata for a confirmed campaign. Requires Pro or Analyst tier account.

| Attribute         | Value                                                           |
| ----------------- | --------------------------------------------------------------- |
| **Method**        | GET                                                             |
| **Path**          | `/v1/campaigns/:id/permalink`                                   |
| **Auth**          | JWT — analyst, guardian, staff (Pro/Analyst tier accounts only) |
| **NestJS module** | `DashboardModule` — `CampaignController`                        |

**Response DTO** (`CampaignPermalinkResponseDto`):

```typescript
export class CampaignPermalinkResponseDto {
  campaign_id: string;
  permalink_url: string; // https://dissipate.io/c/{campaign_id}
  verify_url: string; // https://dissipate.io/c/{campaign_id}/verify
  signed_at: string;
  algorithm: 'HMAC-SHA256';
  snapshot: {
    confidence: number;
    narrative_summary: string;
    evidence_chain_summary: string;
    timeline: { first_seen: string; last_seen: string; confirmed_at: string };
    account_count: number;
    confirmed_by: string;
  };
}
```

---

#### GET /v1/trust-scores

Returns aggregated trust score statistics for analyst dashboard views. Not per-account; returns distribution and summary statistics.

| Attribute         | Value                                   |
| ----------------- | --------------------------------------- |
| **Method**        | GET                                     |
| **Path**          | `/v1/trust-scores`                      |
| **Auth**          | JWT — analyst, guardian, staff          |
| **NestJS module** | `DashboardModule` — `AccountController` |

**Response DTO** (`TrustScoreStatsResponseDto`):

```typescript
export class TrustScoreStatsResponseDto {
  total_collectors: number;
  band_distribution: Record<'A' | 'B' | 'C' | 'D', number>;
  mean_score: number;
  updated_at: string;
}
```

---

### 6.3 Guardian API

Guardian-specific actions. Requires `guardian` or `staff` role in addition to JWT auth.

---

#### GET /v1/guardian/queue

Returns campaigns in the Guardian review queue awaiting Guardian vote.

| Attribute         | Value                                    |
| ----------------- | ---------------------------------------- |
| **Method**        | GET                                      |
| **Path**          | `/v1/guardian/queue`                     |
| **Auth**          | JWT — guardian, staff                    |
| **NestJS module** | `DashboardModule` — `GuardianController` |
| **Rate limit**    | 600 req/hr                               |

**Response DTO** (`GuardianQueueItemDto[]`):

```typescript
export class GuardianQueueItemDto {
  campaign_id: string;
  name: string;
  status: 'under_review';
  confidence: number;
  platforms: PlatformType[];
  account_count: number;
  pending_votes: number;
  required_votes: number;
  queued_at: string;
  priority: 'high' | 'normal' | 'low';
}
```

---

#### POST /v1/guardian/vote

Casts a Guardian vote on a campaign (confirm or reject).

| Attribute         | Value                                    |
| ----------------- | ---------------------------------------- |
| **Method**        | POST                                     |
| **Path**          | `/v1/guardian/vote`                      |
| **Auth**          | JWT — guardian, staff                    |
| **NestJS module** | `DashboardModule` — `GuardianController` |
| **Rate limit**    | 60 req/hr                                |

**Request DTO** (`GuardianVoteDto`):

```typescript
export class GuardianVoteDto {
  @IsUUID()
  campaign_id: string;

  @IsEnum(['confirm', 'reject'])
  vote: 'confirm' | 'reject';

  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  rationale: string;
}
```

**Response DTO** (`GuardianVoteResponseDto`):

```typescript
export class GuardianVoteResponseDto {
  campaign_id: string;
  vote_id: string;
  vote: 'confirm' | 'reject';
  votes_recorded: number;
  votes_required: number;
  consensus_reached: boolean;
  new_campaign_status: CampaignStatus | null; // null if consensus not yet reached
}
```

---

#### POST /v1/guardian/escalate

Escalates a campaign to staff arbitration.

| Attribute         | Value                                    |
| ----------------- | ---------------------------------------- |
| **Method**        | POST                                     |
| **Path**          | `/v1/guardian/escalate`                  |
| **Auth**          | JWT — guardian, staff                    |
| **NestJS module** | `DashboardModule` — `GuardianController` |
| **Rate limit**    | 10 req/hr                                |

**Request DTO** (`GuardianEscalateDto`):

```typescript
export class GuardianEscalateDto {
  @IsUUID()
  campaign_id: string;

  @IsString()
  @MinLength(20)
  @MaxLength(2000)
  escalation_reason: string;
}
```

**Response DTO** (`GuardianEscalateResponseDto`):

```typescript
export class GuardianEscalateResponseDto {
  campaign_id: string;
  arbitration_case_id: string;
  escalated_at: string;
  expected_response_by: string; // 72 hours from escalation
}
```

---

### 6.4 Privacy / DSAR API

These endpoints are publicly accessible (no auth required) to ensure data subjects can exercise rights without needing a Dissipate account. Strict IP-based rate limits apply.

---

#### POST /v1/privacy/objection

Receives a GDPR Art. 21/22 objection from a data subject. Creates a DSAR case and triggers score suppression investigation.

| Attribute         | Value                                 |
| ----------------- | ------------------------------------- |
| **Method**        | POST                                  |
| **Path**          | `/v1/privacy/objection`               |
| **Auth**          | None (public endpoint)                |
| **NestJS module** | `PrivacyModule` — `PrivacyController` |
| **Rate limit**    | 5 req/hr per IP                       |

**Request DTO** (`PrivacyObjectionDto`):

```typescript
export class PrivacyObjectionDto {
  @IsEnum(['art21_objection', 'art22_objection', 'erasure_request', 'access_request'])
  request_type: string;

  @IsEmail()
  contact_email: string; // For DSAR response delivery

  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description: string; // Data subject's description of the objection

  @IsOptional()
  @IsString()
  account_pseudonym?: string; // If the data subject knows their pseudonym
  // (they would need to provide their HMAC key
  //  to verify — see §9 for procedure)

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  platform_usernames?: string[]; // Platform usernames to assist lookup

  @IsBoolean()
  @IsTrue({ message: 'Privacy notice acknowledgement is required' })
  privacy_notice_acknowledged: boolean;
}
```

**Processing**:

1. Log the objection in the `dsar_cases` table with `status = 'received'` and a timestamp.
2. If `account_pseudonym` is provided, flag it in Redis: `dsar:pending:{pseudonym} = true` (TTL 90 days). This flag is checked by all score-serving endpoints; matching pseudonyms are excluded from responses until the case is resolved.
3. Create a DSAR case record linked to the analyst review queue.
4. Send an automated acknowledgement email to `contact_email` with the case ID and SLA deadline.
5. Do not attempt to resolve the pseudonym to observations at this stage — that requires analyst review.

**Response DTO** (`PrivacyObjectionResponseDto`):

```typescript
export class PrivacyObjectionResponseDto {
  dsar_case_id: string; // UUID
  status: 'received';
  sla_deadline: string; // ISO 8601 — 30 calendar days from submission
  sla_extension_available: boolean; // true — Art. 12(3) allows 90-day extension
  case_reference: string; // Human-readable reference e.g. "DSAR-2026-00042"
  next_steps: string; // Description of what happens next
  supervisory_authority_info: string; // Name and URL of lead DPA
}
```

---

#### GET /v1/privacy/score-info/:account_pseudonym

Returns transparency information about what data Dissipate holds for a given account pseudonym. Implements GDPR Art. 15 right of access in the context of the pseudonymized architecture.

| Attribute         | Value                                       |
| ----------------- | ------------------------------------------- |
| **Method**        | GET                                         |
| **Path**          | `/v1/privacy/score-info/:account_pseudonym` |
| **Auth**          | None (public endpoint)                      |
| **NestJS module** | `PrivacyModule` — `PrivacyController`       |
| **Rate limit**    | 3 req/hr per IP                             |

**Path parameter**: `account_pseudonym` — the HMAC-SHA-256 pseudonym of the account. The data subject must know this value (derived from their account's HMAC key, which is held locally in the extension). Without the HMAC key, the data subject cannot compute the pseudonym and cannot query this endpoint — by design.

**Response DTO** (`ScoreInfoResponseDto`):

```typescript
export class ScoreInfoResponseDto {
  pseudonym: string;
  record_exists: boolean;
  // If record_exists is false, all fields below are null
  earliest_observation: string | null; // ISO 8601 date only, not time
  latest_observation: string | null;
  observation_count_band: string | null; // "1-10", "11-100", "101-1000", ">1000"
  // Banded to prevent exact count leakage
  campaign_membership: 'none' | 'disputed' | 'retracted' | 'under_review' | 'confirmed' | null;
  score_suppressed: boolean | null; // true if a DSAR objection is pending
  data_categories: string[] | null; // e.g. ["behavioral_metadata", "temporal_patterns"]
  lawful_basis: string | null; // "legitimate_interest (Art. 6(1)(f))"
  retention_policy_url: string | null;
}
```

If the pseudonym is not found, `record_exists: false` is returned — not a 404, to avoid confirming non-existence to unauthorized callers who happen to guess pseudonyms.

---

### 6.5 Enterprise API

Read-only endpoints for enterprise subscribers. Auth is Enterprise API Key (`Authorization: Bearer dsp_ent_*`).

---

#### GET /v1/enterprise/campaigns

Returns a paginated list of confirmed CIB campaigns available to the enterprise subscriber.

| Attribute         | Value                                               |
| ----------------- | --------------------------------------------------- |
| **Method**        | GET                                                 |
| **Path**          | `/v1/enterprise/campaigns`                          |
| **Auth**          | Enterprise API Key (scope: `campaigns:read`)        |
| **NestJS module** | `EnterpriseModule` — `EnterpriseCampaignController` |
| **Rate limit**    | 3,600 req/hr                                        |

Only campaigns with `status = 'confirmed'` and `coordination_score >= 0.7` are included. Disputed and retracted campaigns are excluded. All response fields are aggregate-level; no per-account pseudonymized identifiers are exposed.

**Query parameters**:

```typescript
export class EnterpriseCampaignListQueryDto {
  @IsOptional() @IsISO8601() added_after?: string; // For incremental polling
  @IsOptional() @IsEnum(PlatformType) platform?: PlatformType;
  @IsOptional() @IsNumber() @Min(0.7) @Max(1) min_confidence?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1000) limit?: number; // default 100
  @IsOptional() @IsString() cursor?: string; // Cursor-based pagination
}
```

**Response DTO** (`EnterpriseCampaignSummaryDto`):

```typescript
export class EnterpriseCampaignSummaryDto {
  campaign_id: string;
  name: string;
  status: 'confirmed';
  coordination_score: number;
  platforms: PlatformType[];
  account_count: number;
  observation_count: number;
  first_seen: string;
  last_seen: string;
  confirmed_at: string;
  coordination_types: CoordinationType[];
  primary_narratives: string[];
  stix_bundle_url: string; // Link to GET /v1/enterprise/campaigns/:id/stix
  tlp_marking: 'TLP:WHITE' | 'TLP:GREEN' | 'TLP:AMBER';
}
```

Pagination uses cursor-based pagination (not page/offset) for consistent results when new campaigns are added between pages.

---

#### GET /v1/enterprise/campaigns/:id/stix

Returns a STIX 2.1 bundle for a single confirmed campaign.

| Attribute         | Value                                       |
| ----------------- | ------------------------------------------- |
| **Method**        | GET                                         |
| **Path**          | `/v1/enterprise/campaigns/:id/stix`         |
| **Auth**          | Enterprise API Key (scope: `stix:read`)     |
| **NestJS module** | `EnterpriseModule` — `StixExportController` |
| **Rate limit**    | 600 req/hr                                  |

**Response**: `application/json` — a STIX 2.1 Bundle object. See §7 for the full serialization specification.

**Response headers**:

```
Content-Type: application/json
X-STIX-Version: 2.1
X-Dissipate-Campaign-Version: {campaign_modified_timestamp}
Cache-Control: max-age=300
```

---

#### GET /v1/enterprise/taxii/collections

Returns the TAXII 2.1 collections list. This is a redirect to the TAXII server endpoint and is included here for documentation completeness.

| Attribute         | Value                                  |
| ----------------- | -------------------------------------- |
| **Method**        | GET                                    |
| **Path**          | `/v1/enterprise/taxii/collections`     |
| **Auth**          | Enterprise API Key                     |
| **NestJS module** | `EnterpriseModule` — `TaxiiController` |

Returns HTTP 307 redirect to `/taxii2/roots/dissipate/collections/`. See §7.3 for the full TAXII endpoint specification.

---

### 6.6 Platform Config API (Staff Admin)

These endpoints manage selector configurations for the self-healing selector mechanism (design spec §4.5). They are consumed by staff tooling and the WebSocket gateway's `config_push` event.

---

#### GET /v1/platform-configs/{platform}/current

Retrieve the current selector config for a platform.

| Attribute         | Value                                                 |
| ----------------- | ----------------------------------------------------- |
| **Method**        | GET                                                   |
| **Path**          | `/v1/platform-configs/{platform}/current`             |
| **Auth**          | Collector API Key or Enterprise API Key               |
| **NestJS module** | `PlatformConfigModule` — `PlatformConfigController`   |
| **Guards**        | `@Roles('analyst', 'guardian', 'staff', 'collector')` |

**Path parameters**:

| Parameter  | Type           | Description                                          |
| ---------- | -------------- | ---------------------------------------------------- |
| `platform` | `PlatformType` | The platform identifier (e.g. `twitter`, `facebook`) |

**Response**: Current selector configuration object for the specified platform. Used by the extension to update its DOM selectors without a full release cycle.

---

#### POST /v1/platform-configs

Upload a corrected selector config for a platform. Requires staff role.

| Attribute         | Value                                               |
| ----------------- | --------------------------------------------------- |
| **Method**        | POST                                                |
| **Path**          | `/v1/platform-configs`                              |
| **Auth**          | Collector API Key or Enterprise API Key             |
| **NestJS module** | `PlatformConfigModule` — `PlatformConfigController` |
| **Guards**        | `@Roles('staff')`                                   |

**Request body**: Selector configuration payload for the target platform. Once accepted, the gateway broadcasts a `config_push` WebSocket event to all connected extensions for the affected platform.

---

## 7. STIX/TAXII Export

### 7.1 STIX 2.1 Campaign bundle structure

Each confirmed campaign is serialized as a self-contained STIX 2.1 Bundle. The `StixExporter` service in `EnterpriseModule` is responsible for this mapping.

```typescript
// apps/api/src/app/modules/enterprise/stix/stix-exporter.service.ts

export interface StixBundle {
  type: 'bundle';
  id: string; // bundle--{uuid}
  objects: StixObject[];
}

export interface StixCampaign {
  type: 'campaign';
  spec_version: '2.1';
  id: string; // campaign--{uuid v5, deterministic from dissipate campaign_id}
  created: string;
  modified: string;
  name: string;
  description: string;
  first_seen: string;
  last_seen: string;
  objective: string;
  aliases: string[];
  object_marking_refs: string[]; // TLP marking definition ID

  // Dissipate custom extension properties (x_ prefix, STIX 2.1 §2.9)
  x_dissipate_coordination_score: number;
  x_dissipate_account_count: number;
  x_dissipate_observation_count: number;
  x_dissipate_platforms: string[];
  x_dissipate_coordination_types: string[];
  x_dissipate_mean_time_delta_s: number;
  x_dissipate_primary_narratives: string[];
  x_dissipate_primary_hashtags: string[];
  x_dissipate_confidence_breakdown: {
    structural: number;
    temporal: number;
    content: number;
    behavioral: number;
  };
  x_dissipate_human_review_status: 'confirmed';
  x_dissipate_permalink: string;
}

export interface StixThreatActor {
  type: 'threat-actor';
  spec_version: '2.1';
  id: string; // threat-actor--{uuid}
  created: string;
  modified: string;
  name: string; // e.g. "Cluster-2026-05-A"
  description: string; // e.g. "342 coordinated accounts — aggregate cluster"
  sophistication: 'minimal' | 'intermediate' | 'advanced';
  resource_level: 'individual' | 'club' | 'organization' | 'government';
  object_marking_refs: string[];

  // Aggregate statistics only — no per-account pseudonyms
  x_dissipate_account_count: number;
  x_dissipate_platforms: string[];
  // x_dissipate_account_pseudonyms is intentionally OMITTED to prevent
  // re-identification of individual accounts by enterprise subscribers.
  // Per ADR-013, enterprise API outputs must not expose individual-level
  // pseudonymized identifiers.
}

export interface StixIndicator {
  type: 'indicator';
  spec_version: '2.1';
  id: string;
  created: string;
  modified: string;
  name: string;
  description: string;
  pattern_type: 'stix';
  pattern: string; // SPL placeholder for behavioral patterns (see §7.2)
  valid_from: string;
  object_marking_refs: string[];

  x_dissipate_pattern_type:
    | 'temporal_co_action'
    | 'text_co_occurrence'
    | 'url_co_share'
    | 'media_co_hash';
  x_dissipate_detection_method: string;
  x_dissipate_window_size_s: number;
  x_dissipate_min_account_count: number;
  x_dissipate_platform: string;
}

export interface StixSighting {
  type: 'sighting';
  spec_version: '2.1';
  id: string;
  created: string;
  modified: string;
  sighting_of_ref: string; // indicator-- ID
  first_seen: string;
  last_seen: string;
  count: number; // Aggregate sighting count, not individual observations
  object_marking_refs: string[];

  x_dissipate_platform: string;
  // Observer identity (collector IDs) is NEVER included — would expose
  // collector pseudonyms to enterprise subscribers.
}

export interface StixReport {
  type: 'report';
  spec_version: '2.1';
  id: string;
  created: string;
  modified: string;
  name: string;
  published: string;
  object_refs: string[];
  object_marking_refs: string[];
}
```

### 7.2 Custom extension properties

All Dissipate-specific properties are prefixed `x_dissipate_` per STIX 2.1 §2.9 (Custom Properties). These properties are preserved as-is by STIX-compatible platforms (OpenCTI, MISP) and available in their metadata layers.

SPL behavioral pattern limitation: STIX Pattern Language (SPL) was designed for IOC matching (IP addresses, file hashes, domains). It cannot natively express social behavioral patterns. The `pattern` field on `StixIndicator` objects contains a descriptive placeholder:

```json
{
  "pattern": "[x-dissipate-behavioral-pattern:type = 'temporal_co_action']",
  "pattern_type": "stix"
}
```

The machine-readable detection signal is in `x_dissipate_*` custom properties. Enterprise consumers should parse custom properties for behavioral analysis.

### 7.3 STIX ID stability

STIX object IDs must be stable across bundle regenerations. The `StixExporter` generates deterministic UUIDs using UUID v5 (SHA-1 namespace-namespaced):

```typescript
// Namespace UUID for Dissipate STIX IDs (generated once, fixed permanently)
const DISSIPATE_STIX_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

function stixId(type: string, dissipateId: string): string {
  const uuid = uuidv5(`dissipate:${type}:${dissipateId}`, DISSIPATE_STIX_NAMESPACE);
  return `${type}--${uuid}`;
}
```

When a campaign's `coordination_score` or `status` changes, a new STIX object version is published with an updated `modified` timestamp but the same `id`. TAXII clients receive the updated object via incremental polling.

### 7.4 TLP marking

| Campaign state                             | TLP marking | Rationale                                                   |
| ------------------------------------------ | ----------- | ----------------------------------------------------------- |
| `confirmed` (coordination_score >= 0.85)   | `TLP:WHITE` | High confidence; suitable for public distribution           |
| `confirmed` (coordination_score 0.70–0.84) | `TLP:GREEN` | Confirmed but lower confidence; share within community      |
| Unconfirmed / auto-detected                | `TLP:AMBER` | Human review not yet complete; restrict to known recipients |

TLP marking definitions are included as `marking-definition` objects in every bundle and referenced in each SDO's `object_marking_refs` field.

### 7.5 TAXII 2.1 server

The TAXII server is implemented as a dedicated NestJS controller module within `EnterpriseModule`. It follows the OASIS TAXII 2.1 specification exactly.

```typescript
// apps/api/src/app/modules/enterprise/taxii/taxii.controller.ts

@Controller('taxii2')
export class TaxiiController {

  @Get()
  @Header('Content-Type', 'application/taxii+json;version=2.1')
  getDiscovery(): TaxiiDiscovery { ... }

  @Get('roots')
  @Header('Content-Type', 'application/taxii+json;version=2.1')
  getRoots(): TaxiiApiRoot[] { ... }

  @Get('roots/dissipate')
  @Header('Content-Type', 'application/taxii+json;version=2.1')
  getApiRoot(): TaxiiApiRoot { ... }

  @Get('roots/dissipate/collections')
  @UseGuards(EnterpriseApiKeyGuard)
  @Header('Content-Type', 'application/taxii+json;version=2.1')
  getCollections(@Req() req: any): TaxiiCollections { ... }

  @Get('roots/dissipate/collections/:collectionId')
  @UseGuards(EnterpriseApiKeyGuard)
  getCollectionInfo(@Param('collectionId') id: string): TaxiiCollection { ... }

  @Get('roots/dissipate/collections/:collectionId/objects')
  @UseGuards(EnterpriseApiKeyGuard, TaxiiTierGuard)
  @Header('Content-Type', 'application/taxii+json;version=2.1')
  async getObjects(
    @Param('collectionId') collectionId: string,
    @Query('added_after') addedAfter: string,
    @Query('limit') limit = '100',
    @Headers('accept') accept: string,
    @Res() res: FastifyReply,
  ): Promise<void> {
    // Validate Accept header
    if (!accept?.includes('application/taxii+json;version=2.1')) {
      throw new BadRequestException('Accept: application/taxii+json;version=2.1 required');
    }

    const { objects, addedFirst, addedLast, more } =
      await this.taxiiService.getObjects(collectionId, addedAfter, parseInt(limit, 10));

    res
      .header('X-TAXII-Date-Added-First', addedFirst)
      .header('X-TAXII-Date-Added-Last', addedLast)
      .send({ type: 'bundle', id: `bundle--${uuidv4()}`, objects, more });
  }
}
```

**TAXII collections**:

```
API Root: dissipate
  confirmed-campaigns   — Analyst-verified CIB campaigns (TLP:WHITE / TLP:GREEN)
  detected-campaigns    — Auto-detected campaigns (TLP:AMBER, unconfirmed)
  indicators            — Active CIB coordination pattern indicators
```

All collections are read-only (`can_read: true`, `can_write: false`). Dissipate does not accept external STIX object ingestion.

**Incremental polling**: The `added_after` query parameter filters objects by their `created` timestamp. TAXII clients should poll every 5 minutes at most. The `X-TAXII-Date-Added-First` and `X-TAXII-Date-Added-Last` response headers enable clients to track their polling cursor without storing it locally.

**Retraction propagation**: When a campaign is retracted, a STIX `course-of-action` object is added to the `confirmed-campaigns` collection with `x_dissipate_action_type: 'retraction'` referencing the original campaign ID. Enterprise subscribers polling at their normal interval will receive this retraction notice within their polling window. For subscribers requiring sub-5-minute retraction notification, a retraction webhook endpoint can be configured in the enterprise dashboard.

### 7.6 Privacy constraints on STIX export

Per ADR-013 (Enterprise API Customers section), STIX output must not expose individual-level pseudonymized identifiers:

- `StixThreatActor` objects contain aggregate statistics only — `x_dissipate_account_count`, `x_dissipate_platforms`. The `x_dissipate_account_pseudonyms` array documented in research 016 is intentionally omitted from the production export.
- `StixSighting` objects include aggregate `count` only; observer identifiers (collector IDs) are never included.
- No platform-specific user IDs appear in any exported field.
- All exported campaigns have `coordination_score >= 0.7` (threshold enforced by `StixExporter`).

---

## 8. License Key Security

### 8.1 Key issuance

Keys are issued in two contexts:

| Key type           | Trigger                        | Format                       | Namespace prefix |
| ------------------ | ------------------------------ | ---------------------------- | ---------------- |
| Collector API key  | Account creation (Tier 2/3)    | `dsp_col_{base62(32 bytes)}` | `dsp_col_`       |
| Enterprise API key | Enterprise contract activation | `dsp_ent_{base62(32 bytes)}` | `dsp_ent_`       |

The plaintext key is generated server-side using `crypto.randomBytes(32)` encoded in base62. It is transmitted to the user exactly once (at creation, in the response body over TLS). Dissipate stores only the SHA-256 hash.

### 8.2 What capabilities keys unlock

The key's capabilities are resolved from the database record on each request by `ApiKeyGuard` (collector keys) or `EnterpriseApiKeyGuard` (enterprise keys). The key itself carries no capability claims — it is a lookup token only.

| Key type            | Unlocked capabilities                                                                                 |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| Collector `free`    | Observation submission (50 obs/batch), trust score read, score pushback                               |
| Collector `pro`     | Observation submission (500 obs/batch), trust score read, real-time WebSocket channel, 1-year history |
| Collector `analyst` | Observation submission (5000 obs/batch), full dashboard access, campaign export                       |
| Enterprise          | Enterprise campaign API, STIX bundle export, TAXII polling; no dashboard login                        |

### 8.3 Key security controls

| Control                        | Implementation                                                                                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Hash storage**               | SHA-256 hash in `api_keys.key_hash` column. Plaintext never persisted.                                                                                                               |
| **Constant-time comparison**   | Hash equality is inherently constant-time (fixed-length byte comparison). The guard compares hashes, not raw keys.                                                                   |
| **Device fingerprint binding** | First use binds the key to a device fingerprint (extension UUID + browser fingerprint hash). Mismatches are logged; >3 distinct fingerprints within 1 hour triggers auto-suspension. |
| **Revocation**                 | Instant revocation via dashboard. Redis cache entry deleted immediately; cache TTL (5 min) is the maximum propagation delay.                                                         |
| **Rotation**                   | User-initiated. New key issued; old key enters 24-hour grace period before revocation. Both keys are valid during grace period.                                                      |
| **Compromise detection**       | Automated: `>3 distinct device fingerprints within 1 hour` → key auto-suspended + owner email notification.                                                                          |
| **Secret scanning**            | `dsp_col_` and `dsp_ent_` prefixes enable GitHub Advanced Security and truffleHog to detect accidental commits.                                                                      |
| **Namespace isolation**        | `dsp_ent_` keys are rejected by `ApiKeyGuard` (collector guard) and vice versa. Wrong-namespace keys fail before any DB lookup.                                                      |
| **Key format signing** (§15.9) | Keys are not JWTs and carry no self-contained claims. All authorization is performed server-side against the database record. A compromised key cannot be self-elevated.             |
| **TAXII key reuse**            | Enterprise TAXII endpoints accept the same `dsp_ent_` key as the REST API. No separate TAXII credential needed.                                                                      |

### 8.4 Key rotation procedure

```
1. User requests rotation via dashboard
2. New key generated and returned (one-time display)
3. Old key record: grace_period_until = NOW() + 24h
4. New key record: active = true, linked to same subscriberId
5. After grace_period_until passes: old key.revokedAt = NOW()
6. Redis cache entries for old key hash expire naturally (5-min TTL)
```

---

## 9. GDPR Data Subject Rights Endpoints

### 9.1 Art. 21/22 objection endpoint

`POST /v1/privacy/objection` implements the data subject objection channel required by GDPR Art. 21 (right to object to legitimate interest processing) and Art. 22 (right not to be subject to solely automated decisions).

Per design spec §9.11, Dissipate's primary Art. 22 compliance mechanism is the human-in-the-loop campaign state machine. The objection endpoint is the external channel through which a data subject initiates that human review.

**Processing sequence**:

```
1. Request received → PrivacyController.submitObjection()
2. DTO validated (contact email, description, type, privacy notice acknowledgement)
3. Rate limit checked (5/hr per IP)
4. DSAR case created in dsar_cases table:
     { case_id, request_type, contact_email, description,
       account_pseudonym (if provided), status: 'received',
       received_at, sla_deadline: received_at + 30 days }
5. If account_pseudonym provided:
     Redis: SET dsar:pending:{pseudonym} = case_id  (TTL 90 days)
     Effect: All score-serving endpoints exclude this pseudonym until case resolved
6. DSAR case published to analyst review queue (RabbitMQ: dsar.cases exchange)
7. Acknowledgement email sent to contact_email via notification service
8. Response: { dsar_case_id, status: 'received', sla_deadline, case_reference, ... }
```

**Score suppression behavior**:

When `dsar:pending:{pseudonym}` is set in Redis, the following API responses exclude that pseudonym's data:

- `GET /v1/collector/trust-score` — returns suppressed score band
- `GET /v1/campaigns/:id` — account count excludes suppressed pseudonyms
- `GET /v1/enterprise/campaigns` — same exclusion
- STIX bundle export — excluded from threat-actor cluster statistics
- TAXII feed — excluded until case resolved

The suppression is conservative (exclude while pending) to ensure the Art. 12(3) processing timeline is met.

**Analyst resolution workflow**:

1. Analyst receives case in DSAR queue via `GET /v1/guardian/queue` (DSAR cases are surfaced here).
2. Analyst reviews evidence chain for the relevant campaign and bot score records.
3. Resolution options:
   - **Merit found**: Transition campaign to `disputed` or `retracted` via `POST /v1/campaigns/:id/dispute` or `POST /v1/campaigns/:id/retract`, linking the `dsar_case_id`. Score suppression becomes permanent for retracted campaigns.
   - **No merit**: DSAR case closed with documented rationale. Redis suppression key deleted. Data subject notified of outcome.
4. Data subject notified of outcome within the Art. 12(3) deadline (30 days, extendable to 90 days with notification).

**Response to data subject on outcome**:

The notification email includes:

- The decision (upheld / not upheld)
- If upheld: confirmation that scores/campaign membership have been suppressed and the relevant campaign retracted
- If not upheld: the documented rationale and information on the right to complain to the supervisory authority
- Contact details for the competent supervisory authority (ICO for UK, lead EU DPA for EU residents)

### 9.2 Art. 15 transparency endpoint

`GET /v1/privacy/score-info/:account_pseudonym` implements partial Art. 15 access rights within the constraints of the pseudonymized architecture.

The data subject must know their account pseudonym (derivable from their HMAC key held locally in the browser extension). Without the HMAC key, the pseudonym cannot be computed and the endpoint is inaccessible — this is the intended design.

The endpoint returns the categories and extent of processing, not the underlying observations or raw scores, consistent with ADR-011's necessity and data minimization analysis. Banded counts (not exact) are returned to avoid creating a reverse-lookup attack vector.

### 9.3 GDPR Art. 30 Records of Processing Activities linkage

Each DSAR case record in `dsar_cases` references:

- The applicable lawful basis for the processing being objected to (`legitimate_interest` for third-party accounts, `consent` for collector self-data)
- The processing activity category from the RoPA
- The retention period for the DSAR case itself (5 years for regulatory inspection purposes)

This linkage ensures DSAR cases are auditable and the RoPA remains current.

---

## 10. Error Response Format

### 10.1 RFC 9457 Problem Details

All error responses use `Content-Type: application/problem+json` per RFC 9457 (Problem Details for HTTP APIs). This is enforced by `GlobalExceptionFilter`.

```typescript
// libs/common/filters/http-exception.filter.ts

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(
    private readonly logger: Logger,
    private readonly configService: ConfigService
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    const requestId = (request.headers['x-request-id'] as string) ?? uuidv4();
    const correlationId = request.headers['x-correlation-id'] as string;

    let statusCode: number;
    let errorCode: string;
    let title: string;
    let detail: string;
    let traceCode: string;

    if (exception instanceof ApplicationError) {
      statusCode = exception.statusCode;
      errorCode = exception.errorCode;
      title = exception.title;
      detail = exception.message;
      traceCode = exception.traceCode;
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      errorCode = HttpStatus[statusCode] ?? 'HTTP_ERROR';
      title = exception.message;
      detail = exception.message;
      traceCode = this.generateTraceCode();
    } else {
      // Unknown error — log full exception, return 500 without details
      statusCode = 500;
      errorCode = 'INTERNAL_SERVER_ERROR';
      title = 'Internal Server Error';
      detail = 'An unexpected error occurred';
      traceCode = this.generateTraceCode();
      this.logger.error('Unhandled exception', { exception, requestId, correlationId });
    }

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

  private generateTraceCode(): string {
    return `ERR_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  }

  private buildDebugInfo(exception: unknown): DebugInfo | null {
    if (!(exception instanceof Error)) return null;
    return {
      name: exception.name,
      stack: exception.stack?.split('\n').slice(0, 10),
    };
  }
}
```

### 10.2 Problem Detail schema

```typescript
export interface ProblemDetail {
  type: string; // URN — e.g. "urn:dissipate:error:not-found"
  title: string; // Short description — e.g. "Not Found"
  status: number; // HTTP status code
  detail: string; // Human-readable detail — safe to display to users
  instance: string; // Request path — e.g. "/v1/campaigns/abc123"
  traceCode: string; // Opaque reference for support — e.g. "ERR_1715423400000_A1B2C3"
  requestId: string; // X-Request-ID
  timestamp: string; // ISO 8601
  debugInformation: DebugInfo | null; // null in production; stack trace in dev/staging only
}
```

### 10.3 Standard error codes

| HTTP Status | errorCode                  | Scenario                                                          |
| ----------- | -------------------------- | ----------------------------------------------------------------- |
| 400         | `VALIDATION_ERROR`         | DTO validation failure                                            |
| 400         | `INVALID_BATCH_SIZE`       | Observation batch exceeds tier limit                              |
| 400         | `INVALID_IDEMPOTENCY_KEY`  | Idempotency key is not a valid UUID                               |
| 401         | `MISSING_API_KEY`          | No API key or JWT provided                                        |
| 401         | `INVALID_API_KEY`          | Key not found or hash mismatch                                    |
| 401         | `REVOKED_API_KEY`          | Key has been revoked                                              |
| 401         | `INVALID_TOKEN`            | JWT signature invalid or expired                                  |
| 401         | `TOKEN_REVOKED`            | JWT jti is in revocation set                                      |
| 403         | `INSUFFICIENT_ROLE`        | Authenticated but role does not permit action                     |
| 403         | `TIER_UPGRADE_REQUIRED`    | Feature requires higher subscription tier                         |
| 403         | `DATA_AGREEMENT_REQUIRED`  | Enterprise data agreement must be re-accepted                     |
| 404         | `CAMPAIGN_NOT_FOUND`       | Campaign ID does not exist                                        |
| 404         | `COLLECTOR_NOT_FOUND`      | Collector account does not exist                                  |
| 409         | `INVALID_STATE_TRANSITION` | Campaign state machine constraint violated                        |
| 409         | `IDEMPOTENT_REPLAY`        | Idempotency key already used (returns original response, not 409) |
| 422         | `PSEUDONYM_NOT_FOUND`      | Account pseudonym not in system (privacy endpoint)                |
| 429         | `RATE_LIMIT_EXCEEDED`      | Throttler limit hit                                               |
| 500         | `INTERNAL_SERVER_ERROR`    | Unhandled exception                                               |
| 502         | `UPSTREAM_ERROR`           | External dependency (RabbitMQ, Redis) unavailable                 |
| 503         | `SERVICE_UNAVAILABLE`      | Health check failing; Kubernetes liveness probe                   |

### 10.4 No stack traces to clients

`debugInformation` is always `null` in production (`NODE_ENV=production`). Internal exception details, stack traces, and query parameters are logged to the structured logging pipeline (Grafana Loki via OpenTelemetry) using the `traceCode` as the correlation key. Support teams look up the full context using the `traceCode` provided to the client.

### 10.5 Successful response wrapping

All 2xx responses are wrapped via `ResponseInterceptor`:

```typescript
// Single resource:
{ "data": { "campaign_id": "...", "confidence": 0.84 } }

// List resource:
{ "data": [...], "meta": { "total": 1234, "page": 1, "page_size": 20 } }

// Cursor-paginated (enterprise):
{ "data": [...], "meta": { "cursor": "...", "has_more": true } }

// No content (204):
// No body
```

---

## 11. Testing

### 11.1 Unit tests

Location: `tests/unit/` in each module. Timeout: 5 seconds. All dependencies mocked.

**Guards (per guard):**

- Valid key → returns true, attaches payload
- Missing key → throws `UnauthorizedException`
- Revoked key → throws `UnauthorizedException`
- Wrong namespace key (`dsp_ent_` presented to `ApiKeyGuard`) → throws `UnauthorizedException` before DB lookup
- Enterprise key with expired data agreement → throws `ForbiddenException`
- Device fingerprint mismatch → logs and flags (does not throw on first mismatch)
- > 3 fingerprints in 1 hour → triggers auto-suspension side effect

**RolesGuard:**

- Correct role present → returns true
- Role missing from payload → throws `ForbiddenException`
- No auth context on request → throws `UnauthorizedException`

**TierAwareThrottlerGuard:**

- Free tier: 2nd request within 1 second → throws `ThrottlerException`
- Pro tier: 11th request within 1 second → throws `ThrottlerException`
- Rate limit key is API key hash, not IP

**Validators (per DTO):**

- BatchObservationDto: valid payload → passes; missing required fields → ValidationPipe throws 400; batch size exceeds tier limit → `InvalidBatchSizeError`
- LoginDto: invalid email format → ValidationPipe throws 400; password under 12 chars → throws 400
- PrivacyObjectionDto: `privacy_notice_acknowledged: false` → throws 400

**StixExporter:**

- STIX ID is deterministic (same input → same UUID)
- Campaign with `coordination_score < 0.7` → throws `ExportThresholdError`
- TLP marking assignment: score >= 0.85 → TLP:WHITE; 0.70–0.84 → TLP:GREEN
- STIX bundle contains all required object types (campaign, threat-actor, relationship, indicator, report)
- `x_dissipate_account_pseudonyms` is absent from all output objects

### 11.2 Integration tests

Location: `tests/integration/`. Timeout: 30 seconds. Real PostgreSQL, Redis, and RabbitMQ via Docker Compose test fixtures.

**Full request/response cycle tests (using `@nestjs/testing` + Supertest):**

- `POST /v1/observations/batch` with valid collector API key → HTTP 202, batch published to `q.validate`
- `POST /v1/observations/batch` with revoked key → HTTP 401
- `POST /v1/observations/batch` exceeding batch size → HTTP 400 with `INVALID_BATCH_SIZE` error code
- `POST /v1/observations/batch` with same idempotency key twice → second request returns cached 202 response (no duplicate publish)
- `POST /v1/auth/login` with valid credentials → HTTP 200, access token in body, refresh token in cookie
- `POST /v1/auth/login` with wrong password (×5) → account soft-locked, HTTP 423 with lockout message
- `GET /v1/campaigns` with JWT → HTTP 200 paginated list
- `GET /v1/campaigns` without JWT → HTTP 401
- `POST /v1/campaigns/:id/retract` with analyst role (not guardian) → HTTP 403
- `POST /v1/campaigns/:id/retract` with guardian role → HTTP 200, campaign status `retracted`, retraction event published
- `POST /v1/privacy/objection` → HTTP 202, DSAR case created in DB, `dsar:pending:` Redis key set if pseudonym provided
- `GET /v1/enterprise/campaigns` with enterprise key → HTTP 200, only confirmed campaigns with score >= 0.7 returned
- `GET /v1/enterprise/campaigns/:id/stix` → HTTP 200, valid STIX 2.1 bundle structure
- TAXII `GET /taxii2/roots/dissipate/collections/confirmed-campaigns/objects` → HTTP 200 with `application/taxii+json` content-type and `X-TAXII-Date-Added-*` headers

**Privacy invariant tests** (block CI on failure):

- No observation batch response body contains raw text content
- No STIX bundle contains `x_dissipate_account_pseudonyms` array
- No enterprise API response contains `platform_author_id` or `platform_post_id` fields
- Score responses for pseudonyms with `dsar:pending:` Redis key return suppressed indicator

### 11.3 Contract tests (Pact)

Enterprise API consumers (CTI platforms integrating via TAXII or REST) are the primary contract test targets.

**Provider**: Dissipate API (`apps/api`)
**Consumers**: Reference consumer implementations for OpenCTI, MISP, and a generic TAXII 2.1 client

**Pact test setup:**

```typescript
// tests/contract/enterprise/taxii.pact.spec.ts

describe('TAXII 2.1 Provider Contract', () => {
  let provider: Verifier;

  beforeAll(async () => {
    provider = new Verifier({
      provider: 'dissipate-api',
      pactUrls: ['./pacts/opencti-dissipate-api.json'],
      providerBaseUrl: 'http://localhost:3000',
      stateHandlers: {
        'confirmed campaigns exist': async () => {
          await seedConfirmedCampaigns(testDb);
        },
        'no campaigns exist': async () => {
          await clearCampaigns(testDb);
        },
      },
      beforeEach: async () => {
        await injectEnterpriseApiKey(testRedis, 'dsp_ent_testkey');
      },
    });
  });

  it('validates the TAXII provider contract', () => provider.verifyProvider());
});
```

**Contract tests cover:**

- TAXII Discovery endpoint response structure
- Collections list response structure
- Objects endpoint response structure (STIX bundle format)
- `added_after` incremental polling semantics
- `X-TAXII-Date-Added-First` and `X-TAXII-Date-Added-Last` header presence
- HTTP 406 when `Accept` header is not `application/taxii+json;version=2.1`
- `GET /v1/enterprise/campaigns` pagination cursor semantics
- STIX bundle `spec_version: "2.1"` presence on all objects
- Custom `x_dissipate_*` property presence on campaign objects

Pact contracts are stored in `tests/contract/pacts/` and verified on every CI run against the running API. Consumer teams can publish their own Pact files to the Pact Broker (configured in CI) for automatic verification.

---

## 12. Dependencies

### 12.1 This layer depends on

| Component                               | Dependency type                             | What it provides                                                                                                            |
| --------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Data Layer** (PostgreSQL via Drizzle) | Synchronous (direct DB call)                | User/collector account lookups, API key hash lookups, campaign reads, DSAR case writes                                      |
| **Redis**                               | Synchronous (cache-aside)                   | API key positive/negative cache, JWT revocation set, idempotency key store, DSAR pending pseudonym flags, trust score cache |
| **Ingestion Service**                   | Asynchronous (RabbitMQ publish)             | Observation batches published to `ingest.raw` exchange; ingestion service picks up from queue                               |
| **Campaign Detection Engine**           | Synchronous (direct DB read via repository) | Campaign list and detail read endpoints query PostgreSQL views populated by the detection engine                            |
| **DSAR Worker**                         | Asynchronous (RabbitMQ publish)             | DSAR cases published to `dsar.cases` exchange; DSAR worker handles deletion cascade                                         |
| **Notification Service**                | Asynchronous (RabbitMQ publish)             | Acknowledgement and outcome emails to data subjects                                                                         |
| **Auth Module (internal)**              | Synchronous (module import)                 | JWT signing/verification, refresh token rotation                                                                            |

### 12.2 Consumers of this layer

All other components that need external data access go through this API layer:

- **Browser Extension** — collector authentication, observation submission, score pushback, trust score reads, DSAR self-service
- **Analyst Dashboard** (React frontend) — all campaign, Guardian, and auth endpoints
- **Enterprise subscribers / CTI platforms** — campaign intelligence REST API and TAXII 2.1 feed
- **Data subjects** — privacy/DSAR endpoints (unauthenticated public access)

No component calls another component's domain service directly across the network boundary. All cross-component communication goes through this API layer or through RabbitMQ (for async worker coordination).

### 12.3 Module registration

```typescript
// apps/api/src/app.module.ts

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateAppConfig, isGlobal: true }),
    DrizzleModule.forRootAsync({ useClass: DrizzleConfigService }),
    RedisModule.forRootAsync({ useClass: RedisConfigService }),
    RabbitMQModule.forRootAsync({ useClass: RabbitMQConfigService }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 1000, limit: 1 }]),
    HealthModule,
    AuthModule,
    IngestionModule,
    DashboardModule,
    EnterpriseModule,
    PrivacyModule,
    WebSocketModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_GUARD, useClass: TierAwareThrottlerGuard },
  ],
})
export class AppModule {}
```

### 12.4 NestJS module ownership

| Module             | Owns                                                                                                        | Routes                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `AuthModule`       | JWT strategy, refresh strategy, login/logout/refresh controllers, `ApiKeyService`, `TokenRevocationService` | `/v1/auth/*`                                             |
| `IngestionModule`  | `IngestionController`, `CollectorController`, `DeduplicationService`, `IngestionService`                    | `/v1/observations/*`, `/v1/signals/*`, `/v1/collector/*` |
| `DashboardModule`  | `CampaignController`, `GuardianController`, `AccountController`                                             | `/v1/campaigns/*`, `/v1/guardian/*`, `/v1/trust-scores`  |
| `EnterpriseModule` | `EnterpriseCampaignController`, `StixExportController`, `TaxiiController`, `StixExporter`                   | `/v1/enterprise/*`, `/taxii2/*`                          |
| `PrivacyModule`    | `PrivacyController`, `DsarService`                                                                          | `/v1/privacy/*`                                          |
| `HealthModule`     | `HealthController`                                                                                          | `/health/*`                                              |
| `WebSocketModule`  | `ScorePushbackGateway`, `AlertGateway`                                                                      | WebSocket (Socket.IO)                                    |
