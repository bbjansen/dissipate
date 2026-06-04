# X SSO Authentication & Guest Access — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add X (Twitter) OAuth 2.0 SSO for community users with guest read-only access and feature gating on the public dashboard.

**Architecture:** New `x-auth` NestJS module with X OAuth 2.0 PKCE flow, separate `community_users` Drizzle table, shared `TokenService` extracted from existing auth. Dashboard gets a Zustand auth store, `AuthGate` component for feature locking, and sidebar nav gating. Existing institutional auth module remains untouched.

**Tech Stack:** NestJS 10, Passport, passport-oauth2, Drizzle ORM, PostgreSQL, Redis (ioredis), Next.js 14, Zustand 5, React Query 5, X OAuth 2.0 API.

**Spec:** `docs/superpowers/specs/2026-05-20-x-sso-auth-guest-access-design.md`

---

## File Map

### New files (API)

| File                                                            | Purpose                                                  |
| --------------------------------------------------------------- | -------------------------------------------------------- |
| `infrastructure/database/schema/community-users.schema.ts`      | Drizzle schema for community_users table                 |
| `libs/common/services/token.service.ts`                         | Shared JWT issuance service (extracted from AuthService) |
| `libs/common/decorators/community-auth.decorator.ts`            | `@CommunityAuth()` shorthand decorator                   |
| `apps/api/src/app/modules/x-auth/x-auth.module.ts`              | NestJS module registration                               |
| `apps/api/src/app/modules/x-auth/x-auth.controller.ts`          | OAuth endpoints                                          |
| `apps/api/src/app/modules/x-auth/x-auth.service.ts`             | OAuth logic, profile sync, token encryption              |
| `apps/api/src/app/modules/x-auth/x-auth.repository.ts`          | community_users CRUD                                     |
| `apps/api/src/app/modules/x-auth/dto/x-callback-query.dto.ts`   | Callback query validation                                |
| `apps/api/src/app/modules/x-auth/dto/update-preferences.dto.ts` | Preferences update validation                            |

### New files (Dashboard)

| File                                                      | Purpose                                             |
| --------------------------------------------------------- | --------------------------------------------------- |
| `apps/dashboard/src/shared/stores/auth.store.ts`          | Zustand auth state (user, isAuthenticated, actions) |
| `apps/dashboard/src/shared/components/AuthGate.tsx`       | Locked overlay for gated features                   |
| `apps/dashboard/src/shared/components/ConnectXButton.tsx` | Reusable "Connect with X" button                    |
| `apps/dashboard/src/shared/components/NudgeProvider.tsx`  | Soft nudge context + banners                        |
| `apps/dashboard/src/app/auth/x/callback/page.tsx`         | OAuth callback handler page                         |
| `apps/dashboard/src/app/profile/page.tsx`                 | User profile page                                   |

### Modified files (API)

| File                                            | Change                                                        |
| ----------------------------------------------- | ------------------------------------------------------------- |
| `infrastructure/database/schema/index.ts`       | Add `communityUsers` export                                   |
| `libs/domain/auth/jwt-payload.interface.ts`     | Add `'community'` to `AnalystRole`, add `CommunityJwtPayload` |
| `libs/common/decorators/roles.decorator.ts`     | Add `'community'` to `DissipateRole` union                    |
| `apps/api/src/app/modules/auth/auth.service.ts` | Delegate to shared `TokenService`                             |
| `apps/api/src/app/modules/auth/auth.module.ts`  | Import and export `TokenService`                              |
| `apps/api/src/app.module.ts`                    | Import `XAuthModule`                                          |
| `.env.example`                                  | Add X OAuth + token encryption env vars                       |

### Modified files (Dashboard)

| File                                               | Change                                                        |
| -------------------------------------------------- | ------------------------------------------------------------- |
| `apps/dashboard/src/shared/hooks/useAuth.hook.ts`  | Add `CommunityUser` type, update to read from auth store      |
| `apps/dashboard/src/shared/api/api.client.ts`      | Update `tryRefresh` to also try `/auth/x/refresh`             |
| `apps/dashboard/src/shared/components/Sidebar.tsx` | Add lock icons, remove Settings, add Profile, read auth store |
| `apps/dashboard/src/app/layout.tsx`                | Wrap with auth store hydration + `NudgeProvider`              |
| `apps/dashboard/src/app/login/page.tsx`            | Replace email/password form with "Connect with X" button      |

### Test files

| File                                             | Purpose                                        |
| ------------------------------------------------ | ---------------------------------------------- |
| `apps/api/test/x-auth/x-auth.service.spec.ts`    | Token encryption, profile upsert, JWT issuance |
| `apps/api/test/x-auth/x-auth.controller.spec.ts` | Endpoint routing, callback flow                |
| `apps/api/test/common/token.service.spec.ts`     | Shared token issuance                          |
| `apps/api/test/x-auth/x-auth.repository.spec.ts` | community_users CRUD                           |

---

## Task 1: Database Schema — community_users table

**Files:**

- Create: `infrastructure/database/schema/community-users.schema.ts`
- Modify: `infrastructure/database/schema/index.ts`

- [ ] **Step 1: Create the community_users schema**

```typescript
// infrastructure/database/schema/community-users.schema.ts
import {
  pgTable,
  uuid,
  timestamp,
  text,
  boolean,
  smallint,
  integer,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const communityUsers = pgTable(
  'community_users',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // X identity
    x_user_id: text('x_user_id').notNull().unique(),
    x_handle: text('x_handle').notNull(),
    x_display_name: text('x_display_name'),
    x_avatar_url: text('x_avatar_url'),
    x_banner_url: text('x_banner_url'),
    x_bio: text('x_bio'),
    x_location: text('x_location'),
    x_website_url: text('x_website_url'),
    x_verified: boolean('x_verified'),
    x_account_type: text('x_account_type'),
    x_pinned_tweet_id: text('x_pinned_tweet_id'),

    // X metrics
    x_followers_count: integer('x_followers_count'),
    x_following_count: integer('x_following_count'),
    x_tweet_count: integer('x_tweet_count'),
    x_listed_count: integer('x_listed_count'),
    x_likes_count: integer('x_likes_count'),

    // X account metadata
    x_account_created_at: timestamp('x_account_created_at', { withTimezone: true }),
    x_profile_synced_at: timestamp('x_profile_synced_at', { withTimezone: true }),

    // X tokens (encrypted at rest)
    x_tokens_encrypted: text('x_tokens_encrypted').notNull(),

    // Dissipate identity
    role: text('role').notNull().default('community'),
    collector_key_hash: text('collector_key_hash'),
    collector_tier: smallint('collector_tier').notNull().default(0),
    token_balance: integer('token_balance').notNull().default(0),
    preferences: jsonb('preferences')
      .notNull()
      .default(sql`'{}'::jsonb`),

    // Timestamps
    created_at: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updated_at: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => ({
    xUserIdIdx: index('idx_community_users_x_user_id').on(table.x_user_id),
    xHandleIdx: index('idx_community_users_x_handle').on(table.x_handle),
    collectorTierIdx: index('idx_community_users_collector_tier').on(table.collector_tier),
  })
);
```

- [ ] **Step 2: Add export to barrel file**

Add to `infrastructure/database/schema/index.ts`:

```typescript
export { communityUsers } from './community-users.schema';
```

- [ ] **Step 3: Generate the migration**

Run: `pnpm db:generate`
Expected: Drizzle generates a migration file in `src/infrastructure/database/migrations/` with CREATE TABLE for community_users.

- [ ] **Step 4: Verify the migration SQL**

Read the generated migration file and confirm it contains:

- `CREATE TABLE community_users` with all columns
- `UNIQUE` constraint on `x_user_id`
- Three indexes
- Correct defaults for `role`, `collector_tier`, `token_balance`, `preferences`

- [ ] **Step 5: Commit**

```bash
git add infrastructure/database/schema/community-users.schema.ts infrastructure/database/schema/index.ts src/infrastructure/database/migrations/
git commit -m "feat(db): add community_users schema for X SSO auth"
```

---

## Task 2: Update JWT Payload Types and Role Unions

**Files:**

- Modify: `libs/domain/auth/jwt-payload.interface.ts`
- Modify: `libs/common/decorators/roles.decorator.ts`
- Create: `libs/common/decorators/community-auth.decorator.ts`

- [ ] **Step 1: Add community role to AnalystRole and create CommunityJwtPayload**

In `libs/domain/auth/jwt-payload.interface.ts`, update the file to:

```typescript
// libs/domain/auth/jwt-payload.interface.ts
export type AnalystRole = 'analyst' | 'guardian' | 'staff' | 'public' | 'community';

export interface JwtAccessPayload {
  sub: string;
  role: AnalystRole;
  trust_score_band: 'A' | 'B' | 'C' | 'D';
  iat: number;
  exp: number;
  jti: string;
}

export interface CommunityJwtPayload extends JwtAccessPayload {
  role: 'community';
  x_handle: string;
  collector_tier: number;
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
}
```

- [ ] **Step 2: Add community to DissipateRole**

In `libs/common/decorators/roles.decorator.ts`, replace the type:

```typescript
// libs/common/decorators/roles.decorator.ts
import { SetMetadata } from '@nestjs/common';

export type DissipateRole =
  | 'collector'
  | 'analyst'
  | 'guardian'
  | 'staff'
  | 'enterprise'
  | 'community';
export const ROLES_KEY = 'roles';
export const Roles = (...roles: DissipateRole[]) => SetMetadata(ROLES_KEY, roles);
```

- [ ] **Step 3: Create CommunityAuth decorator**

Create `libs/common/decorators/community-auth.decorator.ts`:

```typescript
// libs/common/decorators/community-auth.decorator.ts
import { Roles } from './roles.decorator';

/**
 * Shorthand: allows any authenticated user (community, analyst, guardian, staff).
 * Use on endpoints that should be accessible to both community and institutional users.
 */
export const CommunityAuth = () => Roles('community', 'analyst', 'guardian', 'staff');
```

- [ ] **Step 4: Run typecheck to verify nothing breaks**

Run: `cd apps/api && pnpm typecheck`
Expected: No type errors. Existing code using `AnalystRole` and `DissipateRole` should still compile since we only added to the unions.

- [ ] **Step 5: Commit**

```bash
git add libs/domain/auth/jwt-payload.interface.ts libs/common/decorators/roles.decorator.ts libs/common/decorators/community-auth.decorator.ts
git commit -m "feat(auth): add community role to JWT payload and role decorators"
```

---

## Task 3: Extract Shared TokenService

**Files:**

- Create: `libs/common/services/token.service.ts`
- Create: `apps/api/test/common/token.service.spec.ts`
- Modify: `apps/api/src/app/modules/auth/auth.service.ts`
- Modify: `apps/api/src/app/modules/auth/auth.module.ts`

- [ ] **Step 1: Write the failing test for TokenService**

Create `apps/api/test/common/token.service.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '../../../../libs/common/services/token.service';
import Redis from 'ioredis';

describe('TokenService', () => {
  let tokenService: TokenService;
  let jwtService: JwtService;
  let redis: Redis;

  beforeEach(() => {
    jwtService = {
      sign: vi.fn().mockReturnValue('mock-token'),
      verify: vi.fn(),
    } as unknown as JwtService;

    redis = {
      set: vi.fn().mockResolvedValue('OK'),
      get: vi.fn().mockResolvedValue(null),
      del: vi.fn().mockResolvedValue(1),
    } as unknown as Redis;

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
        604800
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
      (redis.get as ReturnType<typeof vi.fn>).mockResolvedValue('1');
      expect(await tokenService.isRevoked('jti-abc')).toBe(true);
    });

    it('returns false when JTI is not revoked', async () => {
      expect(await tokenService.isRevoked('jti-abc')).toBe(false);
    });
  });

  describe('validateRefreshJti', () => {
    it('returns stored user ID when JTI exists', async () => {
      (redis.get as ReturnType<typeof vi.fn>).mockResolvedValue('user-123');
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/common/token.service.spec.ts`
Expected: FAIL — `TokenService` does not exist yet.

- [ ] **Step 3: Implement TokenService**

Create `libs/common/services/token.service.ts`:

```typescript
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { v4 as uuidv4 } from 'uuid';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '../../../infrastructure/database/tokens';
import type { AnalystRole } from '../../domain/auth/jwt-payload.interface';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 3600; // 7 days

interface IssueTokenInput {
  sub: string;
  role: AnalystRole;
  trust_score_band: string;
  extraClaims?: Record<string, unknown>;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {}

  async issueTokenPair(
    input: IssueTokenInput
  ): Promise<{ access_token: string; refresh_token: string }> {
    const accessJti = uuidv4();
    const refreshJti = uuidv4();

    const accessPayload = {
      sub: input.sub,
      role: input.role,
      trust_score_band: input.trust_score_band,
      jti: accessJti,
      ...input.extraClaims,
    };

    const refreshPayload = {
      sub: input.sub,
      jti: refreshJti,
    };

    const access_token = this.jwtService.sign(accessPayload, {
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    });
    const refresh_token = this.jwtService.sign(refreshPayload, {
      expiresIn: REFRESH_TOKEN_TTL_SECONDS,
    });

    await this.redis.set(`refresh:${refreshJti}`, input.sub, 'EX', REFRESH_TOKEN_TTL_SECONDS);

    return { access_token, refresh_token };
  }

  async revokeAccess(jti: string): Promise<void> {
    await this.redis.set(`revoked:${jti}`, '1', 'EX', ACCESS_TOKEN_TTL_SECONDS);
  }

  async isRevoked(jti: string): Promise<boolean> {
    const val = await this.redis.get(`revoked:${jti}`);
    return val !== null && val !== undefined;
  }

  async validateRefreshJti(jti: string): Promise<string | null> {
    return this.redis.get(`refresh:${jti}`);
  }

  async rotateRefresh(oldJti: string): Promise<void> {
    await this.redis.del(`refresh:${oldJti}`);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api && npx vitest run test/common/token.service.spec.ts`
Expected: All 6 tests PASS.

- [ ] **Step 5: Refactor AuthService to delegate to TokenService**

Update `apps/api/src/app/modules/auth/auth.service.ts`:

```typescript
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from '../../../../../../libs/common/services/token.service';
import { JwtRefreshPayload } from '../../../../../../libs/domain/auth/jwt-payload.interface';
import { AuthAccountRepository } from './auth-account.repository';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly tokenService: TokenService,
    private readonly accountRepository: AuthAccountRepository
  ) {}

  async login(
    email: string,
    password: string
  ): Promise<{ access_token: string; refresh_token: string }> {
    const account = await this.accountRepository.findByEmail(email);
    if (!account) throw new UnauthorizedException('Invalid credentials');

    const isValid = await this.accountRepository.verifyPassword(account.id, password);
    if (!isValid) throw new UnauthorizedException('Invalid credentials');

    return this.tokenService.issueTokenPair({
      sub: account.id,
      role: account.role as any,
      trust_score_band: account.trust_score_band ?? 'C',
    });
  }

  async refresh(refreshToken: string): Promise<{ access_token: string; refresh_token: string }> {
    let payload: JwtRefreshPayload;
    try {
      payload = this.jwtService.verify<JwtRefreshPayload>(refreshToken, { algorithms: ['RS256'] });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const userId = await this.tokenService.validateRefreshJti(payload.jti);
    if (!userId) throw new UnauthorizedException('Refresh token revoked or expired');

    await this.tokenService.rotateRefresh(payload.jti);

    const account = await this.accountRepository.findById(payload.sub);
    if (!account) throw new UnauthorizedException('Account not found');

    return this.tokenService.issueTokenPair({
      sub: account.id,
      role: account.role as any,
      trust_score_band: account.trust_score_band ?? 'C',
    });
  }

  async logout(jti: string): Promise<void> {
    await this.tokenService.revokeAccess(jti);
  }

  async isRevoked(jti: string): Promise<boolean> {
    return this.tokenService.isRevoked(jti);
  }
}
```

- [ ] **Step 6: Update AuthModule to provide TokenService**

Update `apps/api/src/app/modules/auth/auth.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthAccountRepository } from './auth-account.repository';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtRefreshStrategy } from './strategies/jwt-refresh.strategy';
import { TokenService } from '../../../../../../libs/common/services/token.service';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        privateKey: config.get<string>('JWT_PRIVATE_KEY') ?? '',
        publicKey: config.get<string>('JWT_PUBLIC_KEY') ?? '',
        signOptions: {
          algorithm: 'RS256',
          issuer: 'https://api.dissipate.io',
          audience: 'https://dashboard.dissipate.io',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthAccountRepository, AuthService, TokenService, JwtStrategy, JwtRefreshStrategy],
  exports: [AuthService, TokenService, JwtModule],
})
export class AuthModule {}
```

- [ ] **Step 7: Run typecheck to verify refactor is clean**

Run: `cd apps/api && pnpm typecheck`
Expected: No type errors.

- [ ] **Step 8: Commit**

```bash
git add libs/common/services/token.service.ts apps/api/test/common/token.service.spec.ts apps/api/src/app/modules/auth/auth.service.ts apps/api/src/app/modules/auth/auth.module.ts
git commit -m "refactor(auth): extract shared TokenService from AuthService"
```

---

## Task 4: X Auth Repository

**Files:**

- Create: `apps/api/src/app/modules/x-auth/x-auth.repository.ts`
- Create: `apps/api/test/x-auth/x-auth.repository.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/test/x-auth/x-auth.repository.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { XAuthRepository } from '../../src/app/modules/x-auth/x-auth.repository';

describe('XAuthRepository', () => {
  let repo: XAuthRepository;
  let mockDb: any;

  beforeEach(() => {
    mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
      insert: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([{ id: 'new-uuid' }]),
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
    };

    repo = new XAuthRepository(mockDb);
  });

  it('should be defined', () => {
    expect(repo).toBeDefined();
  });

  it('findByXUserId returns null when not found', async () => {
    const result = await repo.findByXUserId('x-user-999');
    expect(result).toBeNull();
  });

  it('findById returns null when not found', async () => {
    const result = await repo.findById('uuid-999');
    expect(result).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/x-auth/x-auth.repository.spec.ts`
Expected: FAIL — `XAuthRepository` does not exist.

- [ ] **Step 3: Implement XAuthRepository**

Create `apps/api/src/app/modules/x-auth/x-auth.repository.ts`:

```typescript
import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { communityUsers } from '../../../../../../infrastructure/database/schema/community-users.schema';

export type CommunityUser = typeof communityUsers.$inferSelect;
type CommunityUserInsert = typeof communityUsers.$inferInsert;

@Injectable()
export class XAuthRepository extends BaseRepository {
  protected readonly cachePrefix = 'community-user';

  async findByXUserId(xUserId: string): Promise<CommunityUser | null> {
    return this.cached<CommunityUser | null>(`x:${xUserId}`, 60_000, async () => {
      const [row] = await this.db
        .select()
        .from(communityUsers)
        .where(eq(communityUsers.x_user_id, xUserId))
        .limit(1);
      return row ?? null;
    });
  }

  async findById(id: string): Promise<CommunityUser | null> {
    return this.cached<CommunityUser | null>(`id:${id}`, 60_000, async () => {
      const [row] = await this.db
        .select()
        .from(communityUsers)
        .where(eq(communityUsers.id, id))
        .limit(1);
      return row ?? null;
    });
  }

  async upsertByXUserId(data: CommunityUserInsert): Promise<CommunityUser> {
    const existing = await this.findByXUserId(data.x_user_id);

    if (existing) {
      const [updated] = await this.db
        .update(communityUsers)
        .set({
          x_handle: data.x_handle,
          x_display_name: data.x_display_name,
          x_avatar_url: data.x_avatar_url,
          x_banner_url: data.x_banner_url,
          x_bio: data.x_bio,
          x_location: data.x_location,
          x_website_url: data.x_website_url,
          x_verified: data.x_verified,
          x_account_type: data.x_account_type,
          x_pinned_tweet_id: data.x_pinned_tweet_id,
          x_followers_count: data.x_followers_count,
          x_following_count: data.x_following_count,
          x_tweet_count: data.x_tweet_count,
          x_listed_count: data.x_listed_count,
          x_likes_count: data.x_likes_count,
          x_account_created_at: data.x_account_created_at,
          x_profile_synced_at: data.x_profile_synced_at,
          x_tokens_encrypted: data.x_tokens_encrypted,
          updated_at: new Date(),
        })
        .where(eq(communityUsers.x_user_id, data.x_user_id))
        .returning();

      await this.invalidate(`x:${data.x_user_id}`);
      await this.invalidate(`id:${existing.id}`);
      return updated!;
    }

    const [created] = await this.db.insert(communityUsers).values(data).returning();

    return created!;
  }

  async updatePreferences(id: string, preferences: Record<string, unknown>): Promise<void> {
    await this.db
      .update(communityUsers)
      .set({ preferences, updated_at: new Date() })
      .where(eq(communityUsers.id, id));
    await this.invalidate(`id:${id}`);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api && npx vitest run test/x-auth/x-auth.repository.spec.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/x-auth/x-auth.repository.ts apps/api/test/x-auth/x-auth.repository.spec.ts
git commit -m "feat(x-auth): add XAuthRepository for community_users CRUD"
```

---

## Task 5: X Auth Service — OAuth Logic, Token Encryption, Profile Sync

**Files:**

- Create: `apps/api/src/app/modules/x-auth/x-auth.service.ts`
- Create: `apps/api/test/x-auth/x-auth.service.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/test/x-auth/x-auth.service.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { XAuthService } from '../../src/app/modules/x-auth/x-auth.service';
import { XAuthRepository } from '../../src/app/modules/x-auth/x-auth.repository';
import { TokenService } from '../../../../libs/common/services/token.service';
import Redis from 'ioredis';

describe('XAuthService', () => {
  let service: XAuthService;
  let repo: XAuthRepository;
  let tokenService: TokenService;
  let jwtService: JwtService;
  let redis: Redis;
  let config: ConfigService;

  beforeEach(() => {
    repo = {
      findByXUserId: vi.fn().mockResolvedValue(null),
      findById: vi.fn().mockResolvedValue(null),
      upsertByXUserId: vi.fn().mockResolvedValue({
        id: 'community-uuid',
        x_user_id: '123456',
        x_handle: 'testuser',
        role: 'community',
        trust_score_band: 'C',
        collector_tier: 0,
      }),
      updatePreferences: vi.fn().mockResolvedValue(undefined),
    } as unknown as XAuthRepository;

    jwtService = {
      sign: vi.fn().mockReturnValue('mock-token'),
      verify: vi.fn(),
    } as unknown as JwtService;

    redis = {
      set: vi.fn().mockResolvedValue('OK'),
      get: vi.fn().mockResolvedValue(null),
      del: vi.fn().mockResolvedValue(1),
    } as unknown as Redis;

    tokenService = new TokenService(jwtService, redis);

    config = {
      get: vi.fn((key: string) => {
        const map: Record<string, string> = {
          X_CLIENT_ID: 'test-client-id',
          X_CLIENT_SECRET: 'test-client-secret',
          X_CALLBACK_URL: 'http://localhost:3000/v1/auth/x/callback',
          DASHBOARD_URL: 'http://localhost:4200',
          X_TOKEN_ENCRYPTION_KEY: 'a'.repeat(64),
        };
        return map[key];
      }),
    } as unknown as ConfigService;

    service = new XAuthService(config, repo, tokenService, redis);
  });

  describe('generateAuthUrl', () => {
    it('returns a URL and stores state in Redis', async () => {
      const result = await service.generateAuthUrl();
      expect(result).toContain('https://twitter.com/i/oauth2/authorize');
      expect(result).toContain('client_id=test-client-id');
      expect(result).toContain('scope=');
      expect(redis.set).toHaveBeenCalled();
    });
  });

  describe('encryptTokens / decryptTokens', () => {
    it('round-trips token encryption', () => {
      const tokens = { access_token: 'at-123', refresh_token: 'rt-456', expires_at: 1234567890 };
      const encrypted = service.encryptTokens(tokens);
      expect(encrypted).not.toContain('at-123');
      const decrypted = service.decryptTokens(encrypted);
      expect(decrypted).toEqual(tokens);
    });
  });

  describe('exchangeOneTimeCode', () => {
    it('returns null for unknown code', async () => {
      const result = await service.exchangeOneTimeCode('unknown');
      expect(result).toBeNull();
    });

    it('returns tokens for valid code', async () => {
      (redis.get as ReturnType<typeof vi.fn>).mockResolvedValue(
        JSON.stringify({
          access_token: 'mock-token',
          refresh_token: 'mock-token',
        })
      );

      const result = await service.exchangeOneTimeCode('valid-code');
      expect(result).toHaveProperty('access_token');
      expect(result).toHaveProperty('refresh_token');
      expect(redis.del).toHaveBeenCalled();
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/x-auth/x-auth.service.spec.ts`
Expected: FAIL — `XAuthService` does not exist.

- [ ] **Step 3: Implement XAuthService**

Create `apps/api/src/app/modules/x-auth/x-auth.service.ts`:

```typescript
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '../../../../../../infrastructure/database/tokens';
import { TokenService } from '../../../../../../libs/common/services/token.service';
import { XAuthRepository, CommunityUser } from './x-auth.repository';

interface XTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

interface XUserProfile {
  id: string;
  username: string;
  name: string;
  profile_image_url?: string;
  profile_banner_url?: string;
  description?: string;
  location?: string;
  url?: string;
  verified?: boolean;
  verified_type?: string;
  pinned_tweet_id?: string;
  public_metrics?: {
    followers_count: number;
    following_count: number;
    tweet_count: number;
    listed_count: number;
    like_count: number;
  };
  created_at?: string;
}

const OAUTH_STATE_TTL = 300; // 5 minutes
const ONE_TIME_CODE_TTL = 60; // 1 minute
const X_SCOPES = 'users.read tweet.read follows.read offline.access';
const X_AUTHORIZE_URL = 'https://twitter.com/i/oauth2/authorize';
const X_TOKEN_URL = 'https://api.twitter.com/2/oauth2/token';
const X_USER_URL = 'https://api.twitter.com/2/users/me';
const X_USER_FIELDS =
  'id,username,name,profile_image_url,profile_banner_url,description,location,url,verified,verified_type,pinned_tweet_id,public_metrics,created_at';

@Injectable()
export class XAuthService {
  private readonly logger = new Logger(XAuthService.name);
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly callbackUrl: string;
  private readonly dashboardUrl: string;
  private readonly encryptionKey: Buffer;

  constructor(
    private readonly config: ConfigService,
    private readonly repo: XAuthRepository,
    private readonly tokenService: TokenService,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {
    this.clientId = this.config.get<string>('X_CLIENT_ID')!;
    this.clientSecret = this.config.get<string>('X_CLIENT_SECRET')!;
    this.callbackUrl = this.config.get<string>('X_CALLBACK_URL')!;
    this.dashboardUrl = this.config.get<string>('DASHBOARD_URL')!;
    this.encryptionKey = Buffer.from(this.config.get<string>('X_TOKEN_ENCRYPTION_KEY')!, 'hex');
  }

  async generateAuthUrl(): Promise<string> {
    const state = uuidv4();
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = await this.generateCodeChallenge(codeVerifier);

    await this.redis.set(
      `x-oauth:${state}`,
      JSON.stringify({ code_verifier: codeVerifier }),
      'EX',
      OAUTH_STATE_TTL
    );

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: this.callbackUrl,
      scope: X_SCOPES,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return `${X_AUTHORIZE_URL}?${params.toString()}`;
  }

  async handleCallback(code: string, state: string): Promise<string> {
    // Validate state
    const stateData = await this.redis.get(`x-oauth:${state}`);
    if (!stateData) throw new Error('Invalid or expired OAuth state');
    await this.redis.del(`x-oauth:${state}`);

    const { code_verifier } = JSON.parse(stateData);

    // Exchange code for X tokens
    const xTokens = await this.exchangeCodeForTokens(code, code_verifier);

    // Fetch X user profile
    const profile = await this.fetchXProfile(xTokens.access_token);

    // Upsert community user
    const user = await this.repo.upsertByXUserId({
      x_user_id: profile.id,
      x_handle: profile.username,
      x_display_name: profile.name,
      x_avatar_url: profile.profile_image_url,
      x_banner_url: profile.profile_banner_url,
      x_bio: profile.description,
      x_location: profile.location,
      x_website_url: profile.url,
      x_verified: profile.verified,
      x_account_type: profile.verified_type ?? 'personal',
      x_pinned_tweet_id: profile.pinned_tweet_id,
      x_followers_count: profile.public_metrics?.followers_count,
      x_following_count: profile.public_metrics?.following_count,
      x_tweet_count: profile.public_metrics?.tweet_count,
      x_listed_count: profile.public_metrics?.listed_count,
      x_likes_count: profile.public_metrics?.like_count,
      x_account_created_at: profile.created_at ? new Date(profile.created_at) : undefined,
      x_profile_synced_at: new Date(),
      x_tokens_encrypted: this.encryptTokens({
        access_token: xTokens.access_token,
        refresh_token: xTokens.refresh_token,
        expires_at: xTokens.expires_at,
      }),
    });

    // Issue Dissipate JWT pair
    const tokens = await this.tokenService.issueTokenPair({
      sub: user.id,
      role: 'community',
      trust_score_band: 'C',
      extraClaims: {
        x_handle: user.x_handle,
        collector_tier: user.collector_tier,
      },
    });

    // Store as one-time code (not raw tokens in URL)
    const oneTimeCode = uuidv4();
    await this.redis.set(`x-otc:${oneTimeCode}`, JSON.stringify(tokens), 'EX', ONE_TIME_CODE_TTL);

    return `${this.dashboardUrl}/auth/x/callback?code=${oneTimeCode}`;
  }

  async exchangeOneTimeCode(
    code: string
  ): Promise<{ access_token: string; refresh_token: string } | null> {
    const data = await this.redis.get(`x-otc:${code}`);
    if (!data) return null;
    await this.redis.del(`x-otc:${code}`);
    return JSON.parse(data);
  }

  async getProfile(userId: string): Promise<CommunityUser | null> {
    return this.repo.findById(userId);
  }

  async updatePreferences(userId: string, preferences: Record<string, unknown>): Promise<void> {
    return this.repo.updatePreferences(userId, preferences);
  }

  encryptTokens(tokens: XTokens): string {
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const plaintext = JSON.stringify(tokens);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  decryptTokens(encrypted: string): XTokens {
    const [ivHex, tagHex, dataHex] = encrypted.split(':');
    const iv = Buffer.from(ivHex!, 'hex');
    const tag = Buffer.from(tagHex!, 'hex');
    const data = Buffer.from(dataHex!, 'hex');
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  }

  private async exchangeCodeForTokens(
    code: string,
    codeVerifier: string
  ): Promise<{ access_token: string; refresh_token: string; expires_at: number }> {
    const credentials = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');

    const res = await fetch(X_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${credentials}`,
      },
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        redirect_uri: this.callbackUrl,
        code_verifier: codeVerifier,
      }).toString(),
    });

    if (!res.ok) {
      const errorBody = await res.text();
      this.logger.error(`X token exchange failed: ${res.status} ${errorBody}`);
      throw new Error(`X token exchange failed: ${res.status}`);
    }

    const data = await res.json();
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + data.expires_in,
    };
  }

  private async fetchXProfile(accessToken: string): Promise<XUserProfile> {
    const url = `${X_USER_URL}?user.fields=${X_USER_FIELDS}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      const errorBody = await res.text();
      this.logger.error(`X profile fetch failed: ${res.status} ${errorBody}`);
      throw new Error(`X profile fetch failed: ${res.status}`);
    }

    const data = await res.json();
    return data.data as XUserProfile;
  }

  private async generateCodeChallenge(verifier: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(verifier);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Buffer.from(digest).toString('base64url');
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api && npx vitest run test/x-auth/x-auth.service.spec.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/x-auth/x-auth.service.ts apps/api/test/x-auth/x-auth.service.spec.ts
git commit -m "feat(x-auth): add XAuthService with OAuth flow, token encryption, profile sync"
```

---

## Task 6: X Auth DTOs

**Files:**

- Create: `apps/api/src/app/modules/x-auth/dto/x-callback-query.dto.ts`
- Create: `apps/api/src/app/modules/x-auth/dto/update-preferences.dto.ts`

- [ ] **Step 1: Create callback query DTO**

Create `apps/api/src/app/modules/x-auth/dto/x-callback-query.dto.ts`:

```typescript
import { IsNotEmpty, IsString } from 'class-validator';

export class XCallbackQueryDto {
  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsString()
  @IsNotEmpty()
  state!: string;
}
```

- [ ] **Step 2: Create update preferences DTO**

Create `apps/api/src/app/modules/x-auth/dto/update-preferences.dto.ts`:

```typescript
import { IsObject } from 'class-validator';

export class UpdatePreferencesDto {
  @IsObject()
  preferences!: Record<string, unknown>;
}
```

- [ ] **Step 3: Create one-time code exchange DTO**

Create `apps/api/src/app/modules/x-auth/dto/exchange-code.dto.ts`:

```typescript
import { IsNotEmpty, IsString } from 'class-validator';

export class ExchangeCodeDto {
  @IsString()
  @IsNotEmpty()
  code!: string;
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/x-auth/dto/
git commit -m "feat(x-auth): add DTOs for callback, preferences, and code exchange"
```

---

## Task 7: X Auth Controller

**Files:**

- Create: `apps/api/src/app/modules/x-auth/x-auth.controller.ts`
- Create: `apps/api/test/x-auth/x-auth.controller.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/test/x-auth/x-auth.controller.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { XAuthController } from '../../src/app/modules/x-auth/x-auth.controller';
import { XAuthService } from '../../src/app/modules/x-auth/x-auth.service';
import { AuditService } from '../../src/app/modules/audit/audit.service';

describe('XAuthController', () => {
  let controller: XAuthController;
  let service: XAuthService;
  let audit: AuditService;

  beforeEach(() => {
    service = {
      generateAuthUrl: vi.fn().mockResolvedValue('https://twitter.com/i/oauth2/authorize?...'),
      handleCallback: vi
        .fn()
        .mockResolvedValue('http://localhost:4200/auth/x/callback?code=otc-123'),
      exchangeOneTimeCode: vi.fn().mockResolvedValue({ access_token: 'at', refresh_token: 'rt' }),
      getProfile: vi.fn().mockResolvedValue({ id: 'uuid', x_handle: 'test', role: 'community' }),
      updatePreferences: vi.fn().mockResolvedValue(undefined),
    } as unknown as XAuthService;

    audit = {
      log: vi.fn(),
    } as unknown as AuditService;

    controller = new XAuthController(service, audit);
  });

  describe('GET /auth/x', () => {
    it('redirects to X authorize URL', async () => {
      const mockRes = { redirect: vi.fn() };
      await controller.authorize(mockRes as any);
      expect(service.generateAuthUrl).toHaveBeenCalled();
      expect(mockRes.redirect).toHaveBeenCalledWith('https://twitter.com/i/oauth2/authorize?...');
    });
  });

  describe('GET /auth/x/callback', () => {
    it('exchanges code and redirects to dashboard', async () => {
      const mockRes = { redirect: vi.fn() };
      await controller.callback({ code: 'auth-code', state: 'state-123' }, mockRes as any);
      expect(service.handleCallback).toHaveBeenCalledWith('auth-code', 'state-123');
      expect(mockRes.redirect).toHaveBeenCalledWith(
        'http://localhost:4200/auth/x/callback?code=otc-123'
      );
    });
  });

  describe('POST /auth/x/token', () => {
    it('exchanges one-time code for JWT tokens', async () => {
      const result = await controller.exchangeCode({ code: 'otc-123' });
      expect(result).toEqual({ access_token: 'at', refresh_token: 'rt' });
    });
  });

  describe('GET /auth/x/me', () => {
    it('returns user profile', async () => {
      const req = { user: { sub: 'uuid' } };
      const result = await controller.me(req as any);
      expect(result).toHaveProperty('x_handle', 'test');
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx vitest run test/x-auth/x-auth.controller.spec.ts`
Expected: FAIL — `XAuthController` does not exist.

- [ ] **Step 3: Implement XAuthController**

Create `apps/api/src/app/modules/x-auth/x-auth.controller.ts`:

```typescript
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
  Request,
  Response,
  UnauthorizedException,
} from '@nestjs/common';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { Roles } from '../../../../../../libs/common/decorators/roles.decorator';
import { AuditService } from '../audit/audit.service';
import { XAuthService } from './x-auth.service';
import { XCallbackQueryDto } from './dto/x-callback-query.dto';
import { ExchangeCodeDto } from './dto/exchange-code.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import type { Response as ExpressResponse } from 'express';

@Controller({ path: 'auth/x', version: '1' })
export class XAuthController {
  constructor(
    private readonly xAuthService: XAuthService,
    private readonly auditService: AuditService
  ) {}

  @Public()
  @Get()
  async authorize(@Response() res: ExpressResponse): Promise<void> {
    const url = await this.xAuthService.generateAuthUrl();
    res.redirect(url);
  }

  @Public()
  @Get('callback')
  async callback(
    @Query() query: XCallbackQueryDto,
    @Response() res: ExpressResponse
  ): Promise<void> {
    const redirectUrl = await this.xAuthService.handleCallback(query.code, query.state);
    res.redirect(redirectUrl);
  }

  @Public()
  @Post('token')
  @HttpCode(200)
  async exchangeCode(
    @Body() dto: ExchangeCodeDto
  ): Promise<{ access_token: string; refresh_token: string }> {
    const tokens = await this.xAuthService.exchangeOneTimeCode(dto.code);
    if (!tokens) throw new UnauthorizedException('Invalid or expired code');
    return tokens;
  }

  @Roles('community')
  @Get('me')
  async me(@Request() req: any) {
    const profile = await this.xAuthService.getProfile(req.user.sub);
    if (!profile) throw new UnauthorizedException('Profile not found');

    this.auditService.log({
      actor_id: req.user.sub,
      actor_role: 'community',
      action: 'profile.viewed',
      resource_type: 'community_user',
      details: { x_handle: profile.x_handle },
    });

    return {
      id: profile.id,
      x_user_id: profile.x_user_id,
      x_handle: profile.x_handle,
      x_display_name: profile.x_display_name,
      x_avatar_url: profile.x_avatar_url,
      x_banner_url: profile.x_banner_url,
      x_bio: profile.x_bio,
      x_location: profile.x_location,
      x_website_url: profile.x_website_url,
      x_verified: profile.x_verified,
      x_followers_count: profile.x_followers_count,
      x_following_count: profile.x_following_count,
      x_tweet_count: profile.x_tweet_count,
      role: profile.role,
      collector_tier: profile.collector_tier,
      token_balance: profile.token_balance,
      preferences: profile.preferences,
    };
  }

  @Roles('community')
  @Patch('preferences')
  @HttpCode(204)
  async updatePreferences(@Request() req: any, @Body() dto: UpdatePreferencesDto): Promise<void> {
    await this.xAuthService.updatePreferences(req.user.sub, dto.preferences);
  }

  @Roles('community')
  @Post('logout')
  @HttpCode(204)
  async logout(@Request() req: any): Promise<void> {
    this.auditService.log({
      actor_id: req.user.sub,
      actor_role: 'community',
      action: 'logout',
      resource_type: 'session',
      details: { jti: req.user.jti },
    });
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api && npx vitest run test/x-auth/x-auth.controller.spec.ts`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/x-auth/x-auth.controller.ts apps/api/test/x-auth/x-auth.controller.spec.ts
git commit -m "feat(x-auth): add XAuthController with OAuth endpoints"
```

---

## Task 8: X Auth NestJS Module + App Registration

**Files:**

- Create: `apps/api/src/app/modules/x-auth/x-auth.module.ts`
- Modify: `apps/api/src/app.module.ts`
- Modify: `.env.example`

- [ ] **Step 1: Create XAuthModule**

Create `apps/api/src/app/modules/x-auth/x-auth.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { XAuthController } from './x-auth.controller';
import { XAuthService } from './x-auth.service';
import { XAuthRepository } from './x-auth.repository';

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [XAuthController],
  providers: [XAuthService, XAuthRepository],
  exports: [XAuthService],
})
export class XAuthModule {}
```

- [ ] **Step 2: Register XAuthModule in AppModule**

In `apps/api/src/app.module.ts`, add the import:

```typescript
import { XAuthModule } from './app/modules/x-auth/x-auth.module';
```

And add `XAuthModule` to the `imports` array after `AuthModule`.

- [ ] **Step 3: Add environment variables to .env.example**

Append to `.env.example`:

```env
# X OAuth 2.0
X_CLIENT_ID=
X_CLIENT_SECRET=
X_CALLBACK_URL=http://localhost:3000/v1/auth/x/callback
DASHBOARD_URL=http://localhost:4200

# Token encryption (AES-256-GCM key for encrypting X tokens at rest)
# Generate: openssl rand -hex 32
X_TOKEN_ENCRYPTION_KEY=
```

- [ ] **Step 4: Run typecheck to verify module wiring**

Run: `cd apps/api && pnpm typecheck`
Expected: No type errors. The module graph should resolve correctly with AuthModule exporting TokenService and JwtModule.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/x-auth/x-auth.module.ts apps/api/src/app.module.ts .env.example
git commit -m "feat(x-auth): register XAuthModule in app, add env vars"
```

---

## Task 9: Dashboard Auth Store (Zustand)

**Files:**

- Create: `apps/dashboard/src/shared/stores/auth.store.ts`
- Modify: `apps/dashboard/src/shared/hooks/useAuth.hook.ts`
- Modify: `apps/dashboard/src/shared/api/api.client.ts`

- [ ] **Step 1: Create the auth store**

Create `apps/dashboard/src/shared/stores/auth.store.ts`:

```typescript
import { create } from 'zustand';
import { apiClient, getAccessToken, setTokens, clearTokens } from '@/shared/api/api.client';

export interface CommunityUser {
  id: string;
  x_user_id: string;
  x_handle: string;
  x_display_name?: string;
  x_avatar_url?: string;
  x_banner_url?: string;
  x_bio?: string;
  x_location?: string;
  x_website_url?: string;
  x_verified?: boolean;
  x_followers_count?: number;
  x_following_count?: number;
  x_tweet_count?: number;
  role: string;
  collector_tier: number;
  token_balance: number;
  preferences: Record<string, unknown>;
}

interface AuthState {
  user: CommunityUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  hydrate: () => Promise<void>;
  connectWithX: () => void;
  handleCallback: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  migratePreferences: () => Promise<void>;
}

const GUEST_PREFS_KEYS = [
  'sidebar_collapsed',
  'theme',
  'last_viewed_page',
  'table_sort_preferences',
] as const;

function collectGuestPreferences(): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  const prefs: Record<string, unknown> = {};
  for (const key of GUEST_PREFS_KEYS) {
    const val = localStorage.getItem(`dissipate_guest_${key}`);
    if (val !== null) {
      try {
        prefs[key] = JSON.parse(val);
      } catch {
        prefs[key] = val;
      }
    }
  }
  return prefs;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  hydrate: async () => {
    const token = getAccessToken();
    if (!token) {
      set({ isLoading: false });
      return;
    }

    try {
      const user = await apiClient<CommunityUser>('/auth/x/me');
      set({ user, isAuthenticated: true, isLoading: false });
    } catch {
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },

  connectWithX: () => {
    if (typeof window === 'undefined') return;
    sessionStorage.setItem('dissipate_return_url', window.location.pathname);
    window.location.href = `${API_BASE}/v1/auth/x`;
  },

  handleCallback: async (code: string) => {
    const res = await fetch(`${API_BASE}/v1/auth/x/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });

    if (!res.ok) throw new Error('Failed to exchange code');

    const { access_token, refresh_token } = await res.json();
    setTokens(access_token, refresh_token);

    // Fetch profile
    const user = await apiClient<CommunityUser>('/auth/x/me');
    set({ user, isAuthenticated: true, isLoading: false });

    // Migrate guest preferences
    await get().migratePreferences();
  },

  logout: async () => {
    try {
      await apiClient('/auth/x/logout', { method: 'POST' });
    } catch {
      /* best effort */
    }
    clearTokens();
    set({ user: null, isAuthenticated: false });
  },

  refreshProfile: async () => {
    try {
      const user = await apiClient<CommunityUser>('/auth/x/me');
      set({ user });
    } catch {
      /* ignore */
    }
  },

  migratePreferences: async () => {
    const prefs = collectGuestPreferences();
    if (Object.keys(prefs).length === 0) return;
    try {
      await apiClient('/auth/x/preferences', {
        method: 'PATCH',
        body: { preferences: prefs },
      });
      // Clear guest prefs after migration
      for (const key of GUEST_PREFS_KEYS) {
        localStorage.removeItem(`dissipate_guest_${key}`);
      }
    } catch {
      /* non-critical */
    }
  },
}));
```

- [ ] **Step 2: Update useAuth hook to read from store**

Update `apps/dashboard/src/shared/hooks/useAuth.hook.ts`:

```typescript
import { useAuthStore, CommunityUser } from '@/shared/stores/auth.store';

export type UserRole = 'analyst' | 'guardian' | 'staff' | 'public' | 'community';

export interface AuthUser {
  id: string;
  email?: string;
  role: UserRole;
  display_name?: string;
  trust_score_band?: string;
  // Community fields
  x_handle?: string;
  x_avatar_url?: string;
  collector_tier?: number;
  token_balance?: number;
}

export function useAuth() {
  const { user, isAuthenticated, isLoading } = useAuthStore();

  const authUser: AuthUser | undefined = user
    ? {
        id: user.id,
        role: user.role as UserRole,
        display_name: user.x_display_name ?? user.x_handle,
        x_handle: user.x_handle,
        x_avatar_url: user.x_avatar_url,
        collector_tier: user.collector_tier,
        token_balance: user.token_balance,
      }
    : undefined;

  return {
    data: authUser,
    isAuthenticated,
    isLoading,
    isError: false,
    error: null,
  };
}

export { CommunityUser };
```

- [ ] **Step 3: Update api.client.ts tryRefresh to also handle X auth refresh**

In `apps/dashboard/src/shared/api/api.client.ts`, update the `tryRefresh` function to also attempt the X refresh endpoint. Replace the existing `tryRefresh` function:

```typescript
async function tryRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  // Try X auth refresh first (community users), fall back to institutional
  const endpoints = [
    `${BASE_URL}${API_PREFIX}/auth/x/refresh`,
    `${BASE_URL}${API_PREFIX}/auth/refresh`,
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      setTokens(data.access_token, data.refresh_token);
      return true;
    } catch {
      continue;
    }
  }

  return false;
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/shared/stores/auth.store.ts apps/dashboard/src/shared/hooks/useAuth.hook.ts apps/dashboard/src/shared/api/api.client.ts
git commit -m "feat(dashboard): add Zustand auth store and update useAuth hook"
```

---

## Task 10: ConnectXButton and AuthGate Components

**Files:**

- Create: `apps/dashboard/src/shared/components/ConnectXButton.tsx`
- Create: `apps/dashboard/src/shared/components/AuthGate.tsx`

- [ ] **Step 1: Create ConnectXButton**

Create `apps/dashboard/src/shared/components/ConnectXButton.tsx`:

```tsx
'use client';

import { useAuthStore } from '@/shared/stores/auth.store';

interface ConnectXButtonProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ConnectXButton({ size = 'md', className = '' }: ConnectXButtonProps) {
  const connectWithX = useAuthStore((s) => s.connectWithX);

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  };

  return (
    <button
      type="button"
      onClick={connectWithX}
      className={`inline-flex items-center gap-2 rounded-lg bg-white text-black font-semibold transition-all hover:bg-gray-100 active:scale-[0.98] ${sizeClasses[size]} ${className}`}
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
      Connect with X
    </button>
  );
}
```

- [ ] **Step 2: Create AuthGate**

Create `apps/dashboard/src/shared/components/AuthGate.tsx`:

```tsx
'use client';

import { ReactNode } from 'react';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from './ConnectXButton';

interface AuthGateProps {
  children: ReactNode;
  feature: string;
  preview?: string;
  stat?: string;
}

export function AuthGate({ children, feature, preview, stat }: AuthGateProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (isAuthenticated) return <>{children}</>;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
      {/* Blurred background effect */}
      <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 via-transparent to-purple-500/5" />

      <div className="relative z-10 flex flex-col items-center gap-4 px-8 py-12 text-center">
        {/* Lock icon */}
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-card)] border border-[var(--border-primary)]">
          <svg
            className="h-5 w-5 text-[var(--text-muted)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
            />
          </svg>
        </div>

        {/* Feature name */}
        <h3 className="text-lg font-semibold text-[var(--text-primary)]">{feature}</h3>

        {/* Preview text */}
        {preview && <p className="max-w-sm text-sm text-[var(--text-secondary)]">{preview}</p>}

        {/* Live stat */}
        {stat && <p className="text-xs font-mono text-[var(--accent-primary)]">{stat}</p>}

        {/* CTA */}
        <ConnectXButton size="md" className="mt-2" />
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/shared/components/ConnectXButton.tsx apps/dashboard/src/shared/components/AuthGate.tsx
git commit -m "feat(dashboard): add ConnectXButton and AuthGate components"
```

---

## Task 11: OAuth Callback Page

**Files:**

- Create: `apps/dashboard/src/app/auth/x/callback/page.tsx`

- [ ] **Step 1: Create the callback page**

Create `apps/dashboard/src/app/auth/x/callback/page.tsx`:

```tsx
'use client';

import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/shared/stores/auth.store';

export default function XCallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const handleCallback = useAuthStore((s) => s.handleCallback);
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const code = searchParams.get('code');
    if (!code) {
      router.replace('/');
      return;
    }

    handleCallback(code)
      .then(() => {
        const returnUrl = sessionStorage.getItem('dissipate_return_url') ?? '/';
        sessionStorage.removeItem('dissipate_return_url');
        router.replace(returnUrl);
      })
      .catch(() => {
        router.replace('/?auth_error=1');
      });
  }, [searchParams, handleCallback, router]);

  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
        <p className="text-sm text-[var(--text-secondary)]">Connecting your X account...</p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/app/auth/x/callback/page.tsx
git commit -m "feat(dashboard): add X OAuth callback page"
```

---

## Task 12: Update Layout with Auth Hydration

**Files:**

- Modify: `apps/dashboard/src/app/layout.tsx`

- [ ] **Step 1: Add auth store hydration to layout**

Update `apps/dashboard/src/app/layout.tsx`. Add the `AuthHydrator` component inside the providers:

Add this import at the top:

```typescript
import { useAuthStore } from '@/shared/stores/auth.store';
import { useEffect } from 'react';
```

Add this component before the default export:

```typescript
function AuthHydrator({ children }: { children: React.ReactNode }) {
  const hydrate = useAuthStore((s) => s.hydrate)
  useEffect(() => { hydrate() }, [hydrate])
  return <>{children}</>
}
```

Wrap `children` in the layout's JSX with `AuthHydrator`:

```tsx
<SocketProvider>
  <CommandPalette />
  <KeyboardShortcutsProvider />
  <Sidebar />
  <main className="flex-1 min-w-0 overflow-hidden pb-7">
    <AuthHydrator>{children}</AuthHydrator>
  </main>
  <BottomBar />
</SocketProvider>
```

- [ ] **Step 2: Run the dashboard dev server and verify no errors**

Run: `cd apps/dashboard && pnpm dev`
Expected: Dashboard loads without errors. Auth store hydrates — if no token, sets `isLoading: false` and `isAuthenticated: false`. Guest experience works as before.

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/app/layout.tsx
git commit -m "feat(dashboard): add auth store hydration to root layout"
```

---

## Task 13: Sidebar Nav Gating

**Files:**

- Modify: `apps/dashboard/src/shared/components/Sidebar.tsx`

- [ ] **Step 1: Update NAV_ITEMS with gating metadata and replace Settings with Profile**

Update the `Sidebar.tsx` file. Replace the `NAV_ITEMS` constant and add auth store import:

Add import at top:

```typescript
import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from './ConnectXButton';
```

Replace the `NAV_ITEMS` constant:

```typescript
const NAV_ITEMS = [
  {
    href: '/',
    label: 'Overview',
    icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1',
    badgeKey: 'observations' as const,
    gated: false,
  },
  {
    href: '/campaigns',
    label: 'Campaigns',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2',
    badgeKey: 'open_campaigns' as const,
    gated: false,
  },
  {
    href: '/accounts',
    label: 'Accounts',
    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
    badgeKey: 'accounts' as const,
    gated: false,
  },
  {
    href: '/entities',
    label: 'Entities',
    icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
    badgeKey: 'entities' as const,
    gated: false,
  },
  {
    href: '/network',
    label: 'Network',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
    badgeKey: 'edges' as const,
    gated: false,
  },
  {
    href: '/alerts',
    label: 'Alerts',
    icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
    badgeKey: 'alerts_24h' as const,
    gated: true,
  },
  {
    href: '/activity',
    label: 'Live Feed',
    icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75',
    badgeKey: undefined,
    gated: true,
  },
  {
    href: '/investigations',
    label: 'Investigations',
    icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
    badgeKey: undefined,
    gated: true,
  },
  {
    href: '/reports',
    label: 'Reports',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z',
    badgeKey: undefined,
    gated: true,
  },
  {
    href: '/workspace',
    label: 'Workspace',
    icon: 'M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z',
    badgeKey: undefined,
    gated: true,
  },
  {
    href: '/audit',
    label: 'Audit Log',
    icon: 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
    badgeKey: undefined,
    gated: true,
  },
] as const;
```

- [ ] **Step 2: Add auth state reading and lock icon rendering**

Inside the `Sidebar` function, add:

```typescript
const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
const user = useAuthStore((s) => s.user);
```

In the nav item rendering loop, after the existing badge, add a lock icon for gated items when not authenticated:

```tsx
{
  /* Lock icon for gated items */
}
{
  !collapsed && item.gated && !isAuthenticated && (
    <svg
      className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
      />
    </svg>
  );
}
```

- [ ] **Step 3: Add Profile nav item and Connect with X button at bottom**

After the nav items loop and before the Saved Views section, add:

```tsx
{
  /* Profile — only when authenticated */
}
{
  isAuthenticated && (
    <Link
      href="/profile"
      title={collapsed ? 'Profile' : undefined}
      className={`group relative flex items-center rounded-lg py-2 text-xs transition-all duration-200 ${
        collapsed ? 'justify-center px-2' : 'gap-3 px-3'
      } ${
        pathname === '/profile'
          ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
      }`}
    >
      {user?.x_avatar_url ? (
        <img src={user.x_avatar_url} alt="" className="h-4 w-4 rounded-full shrink-0" />
      ) : (
        <svg
          className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
          />
        </svg>
      )}
      {!collapsed && <span className="flex-1">Profile</span>}
    </Link>
  );
}

{
  /* Connect with X — only when not authenticated */
}
{
  !isAuthenticated && !collapsed && (
    <div className="px-2 pt-2">
      <ConnectXButton size="sm" className="w-full justify-center" />
    </div>
  );
}
```

- [ ] **Step 4: Remove Settings nav item**

The Settings entry is already removed from `NAV_ITEMS` in Step 1 (it's no longer in the array).

- [ ] **Step 5: Run dev server and verify sidebar renders correctly**

Run: `cd apps/dashboard && pnpm dev`
Expected: Sidebar shows 11 nav items. Gated items show lock icons. "Connect with X" button appears at bottom. No Settings link. Profile link does not appear (not authenticated).

- [ ] **Step 6: Commit**

```bash
git add apps/dashboard/src/shared/components/Sidebar.tsx
git commit -m "feat(dashboard): add nav gating with lock icons and Connect with X button"
```

---

## Task 14: Apply AuthGate to Gated Pages

**Files:**

- Modify: `apps/dashboard/src/app/alerts/page.tsx`
- Modify: `apps/dashboard/src/app/activity/page.tsx`
- Modify: `apps/dashboard/src/app/investigations/page.tsx`
- Modify: `apps/dashboard/src/app/reports/page.tsx`
- Modify: `apps/dashboard/src/app/workspace/page.tsx`
- Modify: `apps/dashboard/src/app/audit/page.tsx`

- [ ] **Step 1: Wrap each gated page with AuthGate**

For each of the six gated pages, wrap the existing page content with `AuthGate`. The pattern is the same for each — import `AuthGate` and wrap the root element:

```tsx
import { AuthGate } from '@/shared/components/AuthGate';
```

Then wrap the existing JSX:

**alerts/page.tsx:**

```tsx
<AuthGate
  feature="Alerts"
  preview="Monitor, triage, and respond to detected CIB alerts in real-time"
  stat={/* alerts count from existing hook */}
>
  {/* existing alerts page content */}
</AuthGate>
```

**activity/page.tsx:**

```tsx
<AuthGate
  feature="Live Feed"
  preview="Real-time stream of enrichment findings from the detection pipeline"
>
  {/* existing activity page content */}
</AuthGate>
```

**investigations/page.tsx:**

```tsx
<AuthGate
  feature="Investigations"
  preview="Build custom cases, track evidence, and collaborate on threat analysis"
>
  {/* existing investigations page content */}
</AuthGate>
```

**reports/page.tsx:**

```tsx
<AuthGate feature="Reports" preview="Generate pre-built intelligence and compliance reports">
  {/* existing reports page content */}
</AuthGate>
```

**workspace/page.tsx:**

```tsx
<AuthGate feature="Workspace" preview="Create custom dashboards tailored to your workflow">
  {/* existing workspace page content */}
</AuthGate>
```

**audit/page.tsx:**

```tsx
<AuthGate
  feature="Audit Log"
  preview="Review all platform actions for compliance and investigation"
>
  {/* existing audit page content */}
</AuthGate>
```

- [ ] **Step 2: Run dev server, navigate to each gated page**

Run: `cd apps/dashboard && pnpm dev`
Expected: Each gated page shows the AuthGate locked overlay with the feature name, description, and Connect with X button. Non-gated pages (overview, campaigns, accounts, entities, network) render normally.

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/app/alerts/page.tsx apps/dashboard/src/app/activity/page.tsx apps/dashboard/src/app/investigations/page.tsx apps/dashboard/src/app/reports/page.tsx apps/dashboard/src/app/workspace/page.tsx apps/dashboard/src/app/audit/page.tsx
git commit -m "feat(dashboard): apply AuthGate to locked pages (alerts, feed, investigations, reports, workspace, audit)"
```

---

## Task 15: Update Login Page to X Connect

**Files:**

- Modify: `apps/dashboard/src/app/login/page.tsx`

- [ ] **Step 1: Replace email/password form with Connect with X**

Replace the entire login page content with a clean X connect page:

```tsx
'use client';

import { ConnectXButton } from '@/shared/components/ConnectXButton';

export default function LoginPage() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="flex flex-col items-center gap-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-500/10 border border-cyan-500/20">
          <svg
            className="h-8 w-8 text-cyan-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
            />
          </svg>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Welcome to Dissipate</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Connect your X account to unlock workspaces, investigations, reports, and more.
          </p>
        </div>

        <ConnectXButton size="lg" />

        <p className="mt-4 max-w-xs text-xs text-[var(--text-muted)]">
          By connecting, you agree to share your public X profile data. Your data helps power
          coordinated inauthentic behavior detection.
        </p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Run dev server and verify the login page**

Run: `cd apps/dashboard && pnpm dev`
Navigate to `/login`. Expected: Clean page with Dissipate branding, "Connect with X" button, and consent text. No email/password form.

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/app/login/page.tsx
git commit -m "feat(dashboard): replace login page with X connect flow"
```

---

## Task 16: Profile Page

**Files:**

- Create: `apps/dashboard/src/app/profile/page.tsx`

- [ ] **Step 1: Create the profile page**

Create `apps/dashboard/src/app/profile/page.tsx`:

```tsx
'use client';

import { useAuthStore } from '@/shared/stores/auth.store';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function ProfilePage() {
  const { user, isAuthenticated, isLoading, logout } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/');
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !user) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      {/* Header */}
      <div className="flex items-center gap-5">
        {user.x_avatar_url && (
          <img
            src={user.x_avatar_url}
            alt=""
            className="h-16 w-16 rounded-full border-2 border-[var(--border-primary)]"
          />
        )}
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            {user.x_display_name ?? user.x_handle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">@{user.x_handle}</p>
          {user.x_verified && (
            <span className="mt-1 inline-flex items-center rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-400">
              Verified
            </span>
          )}
        </div>
      </div>

      {/* Bio */}
      {user.x_bio && <p className="mt-4 text-sm text-[var(--text-secondary)]">{user.x_bio}</p>}

      {/* X Metrics */}
      <div className="mt-6 grid grid-cols-3 gap-4">
        <MetricCard label="Followers" value={user.x_followers_count ?? 0} />
        <MetricCard label="Following" value={user.x_following_count ?? 0} />
        <MetricCard label="Tweets" value={user.x_tweet_count ?? 0} />
      </div>

      {/* Dissipate Status */}
      <div className="mt-8 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Collector Status</h2>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <div>
            <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">
              Tier
            </span>
            <p className="mt-1 text-sm font-mono text-[var(--text-primary)]">
              {user.collector_tier === 0 ? 'No Extension' : `Tier ${user.collector_tier}`}
            </p>
          </div>
          <div>
            <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">
              Token Balance
            </span>
            <p className="mt-1 text-sm font-mono text-[var(--accent-primary)]">
              {user.token_balance}
            </p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-8 flex gap-3">
        <button
          type="button"
          onClick={logout}
          className="rounded-lg border border-[var(--border-primary)] px-4 py-2 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card-hover)]"
        >
          Disconnect
        </button>
      </div>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-3">
      <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">
        {label}
      </span>
      <p className="mt-1 text-lg font-mono font-semibold text-[var(--text-primary)]">
        {value >= 1_000_000
          ? `${(value / 1_000_000).toFixed(1)}M`
          : value >= 1_000
            ? `${(value / 1_000).toFixed(1)}K`
            : value}
      </p>
    </div>
  );
}
```

- [ ] **Step 2: Run dev server and verify**

Expected: `/profile` redirects to `/` when not authenticated. When authenticated, shows X profile with metrics and collector status.

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/app/profile/page.tsx
git commit -m "feat(dashboard): add community user profile page"
```

---

## Task 17: NudgeProvider for Soft Conversion Prompts

**Files:**

- Create: `apps/dashboard/src/shared/components/NudgeProvider.tsx`
- Modify: `apps/dashboard/src/app/layout.tsx`

- [ ] **Step 1: Create NudgeProvider**

Create `apps/dashboard/src/shared/components/NudgeProvider.tsx`:

```tsx
'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
  useCallback,
} from 'react';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from './ConnectXButton';

interface NudgeContextValue {
  dismissForSession: () => void;
}

const NudgeContext = createContext<NudgeContextValue>({ dismissForSession: () => {} });
export const useNudge = () => useContext(NudgeContext);

const PAGE_VISIT_THRESHOLD = 3;

export function NudgeProvider({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const pathname = usePathname();
  const [showBanner, setShowBanner] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const pageVisits = useRef(0);

  useEffect(() => {
    if (isAuthenticated || dismissed) return;

    pageVisits.current += 1;
    if (pageVisits.current >= PAGE_VISIT_THRESHOLD) {
      const sessionDismissed = sessionStorage.getItem('dissipate_nudge_dismissed');
      if (!sessionDismissed) {
        setShowBanner(true);
      }
    }
  }, [pathname, isAuthenticated, dismissed]);

  const dismissForSession = useCallback(() => {
    setShowBanner(false);
    setDismissed(true);
    sessionStorage.setItem('dissipate_nudge_dismissed', '1');
  }, []);

  // Check return visitor
  useEffect(() => {
    if (isAuthenticated) return;
    const visited = localStorage.getItem('dissipate_visited');
    if (visited) {
      const sessionDismissed = sessionStorage.getItem('dissipate_nudge_dismissed');
      if (!sessionDismissed) {
        setShowBanner(true);
      }
    }
    localStorage.setItem('dissipate_visited', '1');
  }, [isAuthenticated]);

  return (
    <NudgeContext.Provider value={{ dismissForSession }}>
      {showBanner && !isAuthenticated && (
        <div className="relative z-40 flex items-center justify-between gap-3 border-b border-[var(--border-primary)] bg-[var(--bg-card)] px-4 py-2">
          <p className="text-xs text-[var(--text-secondary)]">
            Enjoying Dissipate? Connect with X to save your session and unlock all features.
          </p>
          <div className="flex items-center gap-2">
            <ConnectXButton size="sm" />
            <button
              type="button"
              onClick={dismissForSession}
              className="rounded p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)]"
              aria-label="Dismiss"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
      {children}
    </NudgeContext.Provider>
  );
}
```

- [ ] **Step 2: Add NudgeProvider to layout**

In `apps/dashboard/src/app/layout.tsx`, import and wrap:

```typescript
import { NudgeProvider } from '@/shared/components/NudgeProvider';
```

Wrap the `<main>` contents:

```tsx
<main className="flex-1 min-w-0 overflow-hidden pb-7 flex flex-col">
  <NudgeProvider>
    <AuthHydrator>{children}</AuthHydrator>
  </NudgeProvider>
</main>
```

- [ ] **Step 3: Run dev server and test nudge behavior**

Expected: After visiting 3+ pages as a guest, a subtle banner appears at the top of the content area. Clicking the X dismisses it for the session.

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/shared/components/NudgeProvider.tsx apps/dashboard/src/app/layout.tsx
git commit -m "feat(dashboard): add NudgeProvider for soft conversion prompts"
```

---

## Task 18: Add X Auth Refresh Endpoint

**Files:**

- Modify: `apps/api/src/app/modules/x-auth/x-auth.controller.ts`
- Modify: `apps/api/src/app/modules/x-auth/x-auth.service.ts`

- [ ] **Step 1: Add refresh method to XAuthService**

Add this method to `XAuthService`:

```typescript
async refresh(refreshToken: string): Promise<{ access_token: string; refresh_token: string }> {
  let payload: { sub: string; jti: string };
  try {
    // Use the JwtService from the AuthModule (imported via TokenService's module)
    const jwtService = new (await import('@nestjs/jwt')).JwtService({
      publicKey: this.config.get<string>('JWT_PUBLIC_KEY'),
    });
    payload = jwtService.verify(refreshToken, { algorithms: ['RS256'] });
  } catch {
    throw new Error('Invalid refresh token');
  }

  const userId = await this.tokenService.validateRefreshJti(payload.jti);
  if (!userId) throw new Error('Refresh token revoked or expired');

  await this.tokenService.rotateRefresh(payload.jti);

  const user = await this.repo.findById(payload.sub);
  if (!user) throw new Error('User not found');

  return this.tokenService.issueTokenPair({
    sub: user.id,
    role: 'community',
    trust_score_band: 'C',
    extraClaims: {
      x_handle: user.x_handle,
      collector_tier: user.collector_tier,
    },
  });
}
```

Wait — this approach dynamically imports JwtService which is messy. Instead, inject JwtService into XAuthService.

Update the `XAuthService` constructor to also accept JwtService:

```typescript
constructor(
  private readonly config: ConfigService,
  private readonly repo: XAuthRepository,
  private readonly tokenService: TokenService,
  private readonly jwtService: JwtService,
  @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis,
) {
```

Add the import:

```typescript
import { JwtService } from '@nestjs/jwt';
```

Then add the `refresh` method:

```typescript
async refresh(refreshToken: string): Promise<{ access_token: string; refresh_token: string }> {
  let payload: { sub: string; jti: string };
  try {
    payload = this.jwtService.verify(refreshToken, { algorithms: ['RS256'] });
  } catch {
    throw new UnauthorizedException('Invalid refresh token');
  }

  const userId = await this.tokenService.validateRefreshJti(payload.jti);
  if (!userId) throw new UnauthorizedException('Refresh token revoked or expired');

  await this.tokenService.rotateRefresh(payload.jti);

  const user = await this.repo.findById(payload.sub);
  if (!user) throw new UnauthorizedException('User not found');

  return this.tokenService.issueTokenPair({
    sub: user.id,
    role: 'community',
    trust_score_band: 'C',
    extraClaims: {
      x_handle: user.x_handle,
      collector_tier: user.collector_tier,
    },
  });
}
```

Add the `UnauthorizedException` import to the existing imports.

- [ ] **Step 2: Add refresh endpoint to XAuthController**

Add this method to `XAuthController`:

```typescript
@Public()
@Post('refresh')
@HttpCode(200)
async refresh(@Body() dto: { refresh_token: string }): Promise<{ access_token: string; refresh_token: string }> {
  return this.xAuthService.refresh(dto.refresh_token);
}
```

- [ ] **Step 3: Run typecheck**

Run: `cd apps/api && pnpm typecheck`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/x-auth/x-auth.service.ts apps/api/src/app/modules/x-auth/x-auth.controller.ts
git commit -m "feat(x-auth): add JWT refresh endpoint for community users"
```

---

## Task 19: Partial-Access Detail Pages (Campaign, Account, Entity)

**Note:** This task modifies the dockview workspace configurations for campaign detail, account detail, and entity detail pages to show a subset of panels to guests and lock the rest. Implementation depends on how each workspace config is structured — the implementor should read each page's workspace definition and apply the `guestPanels` pattern described in the spec.

**Files:**

- Modify: `apps/dashboard/src/app/campaigns/[id]/page.tsx` (or its workspace config)
- Modify: `apps/dashboard/src/app/accounts/[id]/page.tsx` (or its workspace config)
- Modify: `apps/dashboard/src/app/entities/[id]/page.tsx` (or its workspace config)

- [ ] **Step 1: Read existing workspace configs for all three detail pages**

Understand how panels are registered in each dockview workspace. Identify which panels are visible to guests per the spec:

- **Campaign detail:** summary, graph, timeline visible. Evidence (3 items then blur), notes, IOCs, bot scores locked.
- **Account detail:** score card, network mini visible. Remaining 17 panels locked.
- **Entity detail:** co-occurrence graph, mention chart visible. Rest locked.

- [ ] **Step 2: Add isAuthenticated check to each workspace loader**

Import `useAuthStore` in each page. When `isAuthenticated` is false, filter the panels array to only include guest-visible panels. For locked panels, render an `AuthGate` overlay inside the dockview panel slot.

- [ ] **Step 3: Test each detail page as guest and authenticated**

Navigate to a campaign, account, and entity detail page. Verify guest sees partial panels with locks. Authenticated user sees all panels.

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/app/campaigns/ apps/dashboard/src/app/accounts/ apps/dashboard/src/app/entities/
git commit -m "feat(dashboard): add partial-access gating to detail page workspaces"
```

---

## Task 20: Collector Registration Endpoint

**Files:**

- Modify: `apps/api/src/app/modules/x-auth/x-auth.controller.ts`
- Modify: `apps/api/src/app/modules/x-auth/x-auth.service.ts`
- Modify: `apps/api/src/app/modules/x-auth/x-auth.repository.ts`

- [ ] **Step 1: Add registerCollector method to XAuthRepository**

```typescript
async registerCollector(userId: string, keyHash: string): Promise<void> {
  await this.db
    .update(communityUsers)
    .set({
      collector_key_hash: keyHash,
      collector_tier: 1,
      updated_at: new Date(),
    })
    .where(eq(communityUsers.id, userId));
  await this.invalidate(`id:${userId}`);
}
```

- [ ] **Step 2: Add registerCollector method to XAuthService**

```typescript
async registerCollector(userId: string): Promise<{ collector_key: string }> {
  const key = `dsp_col_${randomBytes(24).toString('hex')}`;
  const hash = createHash('sha256').update(key).digest('hex');
  await this.repo.registerCollector(userId, hash);
  return { collector_key: key };
}
```

Add imports: `import { createHash, randomBytes } from 'crypto';`

- [ ] **Step 3: Add endpoint to XAuthController**

```typescript
@Roles('community')
@Post('/collectors/register')
@HttpCode(201)
async registerCollector(@Request() req: any): Promise<{ collector_key: string }> {
  const result = await this.xAuthService.registerCollector(req.user.sub);
  this.auditService.log({
    actor_id: req.user.sub,
    actor_role: 'community',
    action: 'collector.registered',
    resource_type: 'collector',
    details: {},
  });
  return result;
}
```

Note: The controller path is `auth/x` so this endpoint will be at `/v1/auth/x/collectors/register`. Alternatively, create a separate top-level route. The implementor should check the spec and decide — the spec says `/v1/collectors/register` so a separate small controller may be needed. Adjust accordingly.

- [ ] **Step 4: Run typecheck and tests**

Run: `cd apps/api && pnpm typecheck && npx vitest run test/x-auth/`
Expected: All pass.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/x-auth/
git commit -m "feat(x-auth): add collector registration endpoint"
```

---

## Task 21: Final Typecheck and Integration Verification

**Files:** None (verification only)

- [ ] **Step 1: Run full API typecheck**

Run: `cd apps/api && pnpm typecheck`
Expected: Zero type errors.

- [ ] **Step 2: Run full dashboard typecheck**

Run: `cd apps/dashboard && pnpm typecheck`
Expected: Zero type errors.

- [ ] **Step 3: Run all existing tests**

Run: `pnpm test`
Expected: All existing tests still pass. No regressions from the TokenService extraction or role union changes.

- [ ] **Step 4: Run new tests**

Run: `cd apps/api && npx vitest run test/x-auth/ test/common/`
Expected: All new tests pass.

- [ ] **Step 5: Start dev server and manual smoke test**

Run: `cd apps/dashboard && pnpm dev`

Verify:

- Guest can browse: overview, campaigns, campaign detail, accounts, account detail, entities, entity detail, network, campaign compare
- Gated pages (alerts, activity, investigations, reports, workspace, audit) show AuthGate overlay
- Sidebar shows lock icons on gated items
- Settings is not in the nav
- "Connect with X" button appears in sidebar
- Login page shows X connect (no email form)
- Nudge banner appears after 3+ page visits
- Nudge banner can be dismissed

- [ ] **Step 6: Commit any final fixes**

If any fixes were needed during verification, commit them:

```bash
git add -A
git commit -m "fix(auth): address integration issues from smoke testing"
```
