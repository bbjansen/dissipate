# Drizzle NestJS Abstraction Layer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build NestJS-native abstractions on top of Drizzle ORM — base repositories with cache-aside, a standardized CacheModule, pagination utilities, and health checks — without replacing Drizzle itself (per ADR-001).

**Architecture:** Keep Drizzle as the query engine for its write throughput and native pgvector/TimescaleDB support. Layer on NestJS patterns from the nestjs-boilerplate and npo-migration-engine reference projects: `DrizzleModule.forRoot()` for connection lifecycle, `BaseRepository<TTable>` with cache-aside and pagination, `CacheModule` wrapping `@nestjs/cache-manager` + Redis, and `CacheService` with typed operations and logging. Existing repositories extend `BaseRepository` and gain caching/pagination for free. The auth Redis (persistent JWT storage) stays as direct ioredis — it's not a cache.

**Tech Stack:** drizzle-orm (existing), @nestjs/cache-manager, cache-manager-redis-yet, ioredis (existing), @nestjs/terminus (health checks), class-validator + class-transformer (existing)

**Reference Projects:**

- `~/projects/nestjs-boilerplate` — CacheModule, SoftDeletableEntity, PaginatedQuery/Response, file naming, module patterns
- `~/projects/npo/npo-migration-engine` — BaseService, base DTOs, TtlCache, entity patterns, optimistic locking

---

## File Structure

### New Files

```
libs/common/database/
├── drizzle.module.ts              # DrizzleModule with forRoot() static method
├── base.repository.ts             # Abstract BaseRepository<TTable>
├── pagination.dto.ts              # PaginatedQuery, PaginatedResponse<T>
└── repository.types.ts            # SortDirection, FindManyOptions generics

libs/common/cache/
├── cache.module.ts                # CacheModule wrapping @nestjs/cache-manager + redis
└── cache.service.ts               # CacheService — typed get/set/del with logging

libs/common/health/
├── health.module.ts               # HealthModule registering all indicators
├── health.controller.ts           # GET /health endpoint
├── database.health.ts             # Database health indicator (pg pool check)
└── redis.health.ts                # Redis health indicator (PING check)

libs/common/auth/
└── auth-redis.module.ts           # Dedicated module for persistent auth Redis

tests/unit/libs/common/
├── cache/
│   └── cache.service.spec.ts
├── database/
│   ├── base.repository.spec.ts
│   └── pagination.dto.spec.ts
└── health/
    ├── database.health.spec.ts
    └── redis.health.spec.ts
```

### Modified Files

```
infrastructure/database/tokens.ts                           # Add CACHE_SERVICE token
apps/api/src/app/modules/infrastructure/infrastructure.module.ts  # Decompose into sub-modules
apps/api/src/app.module.ts                                  # Import new modules
apps/api/src/app/modules/auth/auth.service.ts               # Inject from AuthRedisModule
apps/api/src/app/modules/dashboard/dashboard.module.ts      # Import DrizzleModule.forFeature
apps/api/src/app/modules/dashboard/campaign/campaign.repository.ts    # Extend BaseRepository
apps/api/src/app/modules/dashboard/guardian/guardian-vote.repository.ts # Extend BaseRepository
apps/api/src/app/modules/auth/auth-account.repository.ts    # Extend BaseRepository
apps/api/src/app/modules/collector-auth/resolvers/api-key.resolver.ts # Use CacheService
apps/api/src/app/modules/observation/dedup/observation-dedup.checker.ts # Use CacheService
package.json                                                 # Add new dependencies
```

---

## Phase 1: Infrastructure Modules

### Task 1: Install Dependencies

**Files:**

- Modify: `package.json`
- Modify: `.npmrc` (verify `save-exact=true`)

- [ ] **Step 1: Install cache and health check packages**

```bash
npm install -E @nestjs/cache-manager@3.0.1 cache-manager-redis-yet@6.0.1 cache-manager@6.4.2 @nestjs/terminus@11.0.0
```

Note: Check the latest exact versions at install time. The above are illustrative — use whatever `npm view <pkg> version` returns.

- [ ] **Step 2: Install dev types if needed**

```bash
npm install -E -D @types/cache-manager@4.0.6
```

Check if `cache-manager-redis-yet` ships its own types first — if yes, skip this step.

- [ ] **Step 3: Verify package.json has exact versions**

```bash
grep -E '[\^~>=*]' package.json | grep -v '//' || echo "All versions are exact"
```

Expected: "All versions are exact"

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore(deps): add cache-manager, terminus for abstraction layer"
```

---

### Task 2: DrizzleModule with forRoot()

**Files:**

- Create: `libs/common/database/drizzle.module.ts`
- Test: `tests/unit/libs/common/database/drizzle.module.spec.ts`

This extracts the Drizzle connection setup from InfrastructureModule into a dedicated, reusable module following TypeORM's `forRootAsync` pattern.

- [ ] **Step 1: Write the module test**

```typescript
// tests/unit/libs/common/database/drizzle.module.spec.ts
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { DrizzleModule } from '../../../../libs/common/database/drizzle.module';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';

describe('DrizzleModule', () => {
  it('should provide DRIZZLE_CONNECTION when forRoot is called', async () => {
    const module = await Test.createTestingModule({
      imports: [
        DrizzleModule.forRoot({
          useFactory: () => {
            // Return a mock db object for testing
            return { select: jest.fn(), insert: jest.fn() } as any;
          },
          inject: [],
        }),
      ],
    }).compile();

    const db = module.get(DRIZZLE_CONNECTION);
    expect(db).toBeDefined();
    expect(db.select).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx jest tests/unit/libs/common/database/drizzle.module.spec.ts --no-coverage
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create DrizzleModule**

```typescript
// libs/common/database/drizzle.module.ts
import { Module, DynamicModule, Global } from '@nestjs/common';
import { DRIZZLE_CONNECTION } from '../../../infrastructure/database/tokens';

export interface DrizzleModuleOptions {
  useFactory: (...args: any[]) => any | Promise<any>;
  inject?: any[];
}

@Global()
@Module({})
export class DrizzleModule {
  static forRoot(options: DrizzleModuleOptions): DynamicModule {
    return {
      module: DrizzleModule,
      global: true,
      providers: [
        {
          provide: DRIZZLE_CONNECTION,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
      ],
      exports: [DRIZZLE_CONNECTION],
    };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx jest tests/unit/libs/common/database/drizzle.module.spec.ts --no-coverage
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add libs/common/database/drizzle.module.ts tests/unit/libs/common/database/drizzle.module.spec.ts
git commit -m "feat(database): add DrizzleModule.forRoot() with NestJS DI pattern"
```

---

### Task 3: CacheModule

**Files:**

- Create: `libs/common/cache/cache.module.ts`
- Test: `tests/unit/libs/common/cache/cache.module.spec.ts`

Wraps `@nestjs/cache-manager` with `cache-manager-redis-yet` as the store. Follows the nestjs-boilerplate redis-cache recipe pattern exactly.

- [ ] **Step 1: Write the module test**

```typescript
// tests/unit/libs/common/cache/cache.module.spec.ts
import { Test } from '@nestjs/testing';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';
import { CacheModule } from '../../../../libs/common/cache/cache.module';

describe('CacheModule', () => {
  it('should provide CACHE_MANAGER', async () => {
    const module = await Test.createTestingModule({
      imports: [
        CacheModule.register({
          useFactory: () => ({
            // In-memory store for tests (no Redis needed)
            ttl: 300_000,
          }),
          inject: [],
        }),
      ],
    }).compile();

    const cacheManager = module.get(CACHE_MANAGER);
    expect(cacheManager).toBeDefined();
    expect(cacheManager.get).toBeDefined();
    expect(cacheManager.set).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx jest tests/unit/libs/common/cache/cache.module.spec.ts --no-coverage
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create CacheModule**

```typescript
// libs/common/cache/cache.module.ts
import { Module, DynamicModule, Global } from '@nestjs/common';
import { CacheModule as NestCacheModule } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';
import { CacheService } from './cache.service';

export interface CacheModuleOptions {
  useFactory: (...args: any[]) => any | Promise<any>;
  inject?: any[];
}

@Global()
@Module({})
export class CacheModule {
  /**
   * Register with custom factory (for testing or custom config).
   */
  static register(options: CacheModuleOptions): DynamicModule {
    return {
      module: CacheModule,
      global: true,
      imports: [
        NestCacheModule.registerAsync({
          isGlobal: true,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        }),
      ],
      providers: [CacheService],
      exports: [NestCacheModule, CacheService],
    };
  }

  /**
   * Production registration with Redis store via ConfigService.
   * Expects REDIS_URL in environment.
   */
  static forRoot(): DynamicModule {
    return {
      module: CacheModule,
      global: true,
      imports: [
        NestCacheModule.registerAsync({
          isGlobal: true,
          inject: [ConfigService],
          useFactory: async (cfg: ConfigService) => {
            const redisUrl = cfg.get<string>('REDIS_URL');
            if (!redisUrl) {
              // Fallback to in-memory cache if no Redis URL
              return { ttl: 300_000 };
            }
            const { redisStore } = await import('cache-manager-redis-yet');
            return {
              store: await redisStore({ url: redisUrl }),
              ttl: cfg.get<number>('CACHE_DEFAULT_TTL', 300) * 1000,
            };
          },
        }),
      ],
      providers: [CacheService],
      exports: [NestCacheModule, CacheService],
    };
  }
}
```

- [ ] **Step 4: Create a minimal CacheService stub** (full implementation in Task 4)

```typescript
// libs/common/cache/cache.service.ts
import { Injectable, Inject, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(CACHE_MANAGER) private readonly cacheManager: Cache) {}

  async get<T>(key: string): Promise<T | undefined> {
    return this.cacheManager.get<T>(key);
  }

  async set(key: string, value: unknown, ttlMs?: number): Promise<void> {
    await this.cacheManager.set(key, value, ttlMs);
  }

  async del(key: string): Promise<void> {
    await this.cacheManager.del(key);
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
npx jest tests/unit/libs/common/cache/cache.module.spec.ts --no-coverage
```

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add libs/common/cache/ tests/unit/libs/common/cache/
git commit -m "feat(cache): add CacheModule with Redis store and NestJS cache-manager"
```

---

### Task 4: CacheService with Logging and Typed Operations

**Files:**

- Modify: `libs/common/cache/cache.service.ts`
- Test: `tests/unit/libs/common/cache/cache.service.spec.ts`

Full implementation with logging, error handling, prefix-based invalidation, and metrics.

- [ ] **Step 1: Write CacheService tests**

```typescript
// tests/unit/libs/common/cache/cache.service.spec.ts
import { Test } from '@nestjs/testing';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { CacheService } from '../../../../libs/common/cache/cache.service';

describe('CacheService', () => {
  let service: CacheService;
  const mockCacheManager = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    store: { keys: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [CacheService, { provide: CACHE_MANAGER, useValue: mockCacheManager }],
    }).compile();
    service = module.get(CacheService);
  });

  describe('get', () => {
    it('should return cached value when present', async () => {
      mockCacheManager.get.mockResolvedValueOnce({ id: '1', name: 'test' });
      const result = await service.get<{ id: string; name: string }>('key:1');
      expect(result).toEqual({ id: '1', name: 'test' });
      expect(mockCacheManager.get).toHaveBeenCalledWith('key:1');
    });

    it('should return undefined on cache miss', async () => {
      mockCacheManager.get.mockResolvedValueOnce(undefined);
      const result = await service.get('key:missing');
      expect(result).toBeUndefined();
    });

    it('should return undefined and log on error', async () => {
      mockCacheManager.get.mockRejectedValueOnce(new Error('Redis down'));
      const result = await service.get('key:broken');
      expect(result).toBeUndefined();
    });
  });

  describe('set', () => {
    it('should set value with TTL', async () => {
      mockCacheManager.set.mockResolvedValueOnce(undefined);
      await service.set('key:1', { data: 'test' }, 60_000);
      expect(mockCacheManager.set).toHaveBeenCalledWith('key:1', { data: 'test' }, 60_000);
    });

    it('should not throw on error', async () => {
      mockCacheManager.set.mockRejectedValueOnce(new Error('Redis down'));
      await expect(service.set('key:1', 'val')).resolves.not.toThrow();
    });
  });

  describe('del', () => {
    it('should delete key', async () => {
      mockCacheManager.del.mockResolvedValueOnce(undefined);
      await service.del('key:1');
      expect(mockCacheManager.del).toHaveBeenCalledWith('key:1');
    });
  });

  describe('getOrSet', () => {
    it('should return cached value without calling factory', async () => {
      mockCacheManager.get.mockResolvedValueOnce('cached-value');
      const factory = jest.fn();
      const result = await service.getOrSet('key:1', 60_000, factory);
      expect(result).toBe('cached-value');
      expect(factory).not.toHaveBeenCalled();
    });

    it('should call factory and cache result on miss', async () => {
      mockCacheManager.get.mockResolvedValueOnce(undefined);
      mockCacheManager.set.mockResolvedValueOnce(undefined);
      const factory = jest.fn().mockResolvedValueOnce('fresh-value');
      const result = await service.getOrSet('key:1', 60_000, factory);
      expect(result).toBe('fresh-value');
      expect(factory).toHaveBeenCalledTimes(1);
      expect(mockCacheManager.set).toHaveBeenCalledWith('key:1', 'fresh-value', 60_000);
    });

    it('should return factory result even if cache set fails', async () => {
      mockCacheManager.get.mockResolvedValueOnce(undefined);
      mockCacheManager.set.mockRejectedValueOnce(new Error('Redis down'));
      const factory = jest.fn().mockResolvedValueOnce('value');
      const result = await service.getOrSet('key:1', 60_000, factory);
      expect(result).toBe('value');
    });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest tests/unit/libs/common/cache/cache.service.spec.ts --no-coverage
```

Expected: FAIL — `getOrSet` not defined.

- [ ] **Step 3: Implement full CacheService**

```typescript
// libs/common/cache/cache.service.ts
import { Injectable, Inject, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(CACHE_MANAGER) private readonly cacheManager: Cache) {}

  async get<T>(key: string): Promise<T | undefined> {
    try {
      return await this.cacheManager.get<T>(key);
    } catch (err) {
      this.logger.warn(`Cache GET failed for "${key}": ${(err as Error).message}`);
      return undefined;
    }
  }

  async set(key: string, value: unknown, ttlMs?: number): Promise<void> {
    try {
      await this.cacheManager.set(key, value, ttlMs);
    } catch (err) {
      this.logger.warn(`Cache SET failed for "${key}": ${(err as Error).message}`);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.cacheManager.del(key);
    } catch (err) {
      this.logger.warn(`Cache DEL failed for "${key}": ${(err as Error).message}`);
    }
  }

  /**
   * Cache-aside pattern: return cached value or call factory, cache result, and return.
   * Cache failures are non-fatal — factory is always the fallback.
   */
  async getOrSet<T>(key: string, ttlMs: number, factory: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== undefined) return cached;

    const result = await factory();
    await this.set(key, result, ttlMs);
    return result;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx jest tests/unit/libs/common/cache/cache.service.spec.ts --no-coverage
```

Expected: PASS (all 7 tests)

- [ ] **Step 5: Commit**

```bash
git add libs/common/cache/cache.service.ts tests/unit/libs/common/cache/cache.service.spec.ts
git commit -m "feat(cache): implement CacheService with cache-aside, logging, error resilience"
```

---

### Task 5: AuthRedisModule (Persistent Auth Redis)

**Files:**

- Create: `libs/common/auth/auth-redis.module.ts`

The auth Redis is persistent JWT storage, not a cache. It stays as direct ioredis but gets its own dedicated module instead of being bundled in InfrastructureModule.

- [ ] **Step 1: Create AuthRedisModule**

```typescript
// libs/common/auth/auth-redis.module.ts
import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '../../../infrastructure/database/tokens';

@Global()
@Module({
  providers: [
    {
      provide: REDIS_AUTH_CONNECTION,
      useFactory: (cfg: ConfigService) =>
        new Redis(cfg.get<string>('REDIS_AUTH_URL') ?? cfg.get<string>('REDIS_URL')!),
      inject: [ConfigService],
    },
  ],
  exports: [REDIS_AUTH_CONNECTION],
})
export class AuthRedisModule {}
```

- [ ] **Step 2: Commit**

```bash
git add libs/common/auth/auth-redis.module.ts
git commit -m "feat(auth): extract AuthRedisModule for persistent JWT token storage"
```

---

## Phase 2: Base Abstractions

### Task 6: Pagination DTOs

**Files:**

- Create: `libs/common/database/pagination.dto.ts`
- Test: `tests/unit/libs/common/database/pagination.dto.spec.ts`

Follows the nestjs-boilerplate pagination recipe. Used by BaseRepository and controllers.

- [ ] **Step 1: Write pagination tests**

```typescript
// tests/unit/libs/common/database/pagination.dto.spec.ts
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { PaginatedQuery, PaginatedResponse } from '../../../../libs/common/database/pagination.dto';

describe('PaginatedQuery', () => {
  it('should have defaults page=1, limit=20', () => {
    const query = plainToInstance(PaginatedQuery, {});
    expect(query.page).toBe(1);
    expect(query.limit).toBe(20);
    expect(query.skip).toBe(0);
  });

  it('should compute skip from page and limit', () => {
    const query = plainToInstance(PaginatedQuery, { page: 3, limit: 10 });
    expect(query.skip).toBe(20);
  });

  it('should reject page < 1', async () => {
    const query = plainToInstance(PaginatedQuery, { page: 0 });
    const errors = await validate(query);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('should reject limit > 100', async () => {
    const query = plainToInstance(PaginatedQuery, { limit: 200 });
    const errors = await validate(query);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('should accept valid page and limit', async () => {
    const query = plainToInstance(PaginatedQuery, { page: 2, limit: 50 });
    const errors = await validate(query);
    expect(errors).toHaveLength(0);
  });
});

describe('PaginatedResponse', () => {
  it('should compute totalPages and hasNextPage', () => {
    const response = new PaginatedResponse(['a', 'b', 'c'], 10, 1, 3);
    expect(response.items).toEqual(['a', 'b', 'c']);
    expect(response.total).toBe(10);
    expect(response.totalPages).toBe(4);
    expect(response.hasNextPage).toBe(true);
    expect(response.hasPreviousPage).toBe(false);
  });

  it('should report hasPreviousPage on page > 1', () => {
    const response = new PaginatedResponse([], 10, 2, 5);
    expect(response.hasPreviousPage).toBe(true);
  });

  it('should report no next page on last page', () => {
    const response = new PaginatedResponse([], 10, 2, 5);
    expect(response.hasNextPage).toBe(false);
  });

  it('should handle empty results', () => {
    const response = new PaginatedResponse([], 0, 1, 20);
    expect(response.totalPages).toBe(0);
    expect(response.hasNextPage).toBe(false);
    expect(response.hasPreviousPage).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest tests/unit/libs/common/database/pagination.dto.spec.ts --no-coverage
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create pagination DTOs**

```typescript
// libs/common/database/pagination.dto.ts
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class PaginatedQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  get skip(): number {
    return (this.page - 1) * this.limit;
  }
}

export class PaginatedResponse<T> {
  readonly items: T[];
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
  readonly hasNextPage: boolean;
  readonly hasPreviousPage: boolean;

  constructor(items: T[], total: number, page: number, limit: number) {
    this.items = items;
    this.total = total;
    this.page = page;
    this.limit = limit;
    this.totalPages = total > 0 ? Math.ceil(total / limit) : 0;
    this.hasNextPage = page < this.totalPages;
    this.hasPreviousPage = page > 1;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx jest tests/unit/libs/common/database/pagination.dto.spec.ts --no-coverage
```

Expected: PASS (all 7 tests)

- [ ] **Step 5: Commit**

```bash
git add libs/common/database/pagination.dto.ts tests/unit/libs/common/database/pagination.dto.spec.ts
git commit -m "feat(database): add PaginatedQuery and PaginatedResponse DTOs"
```

---

### Task 7: BaseRepository

**Files:**

- Create: `libs/common/database/base.repository.ts`
- Test: `tests/unit/libs/common/database/base.repository.spec.ts`

Abstract base class wrapping Drizzle's query builder with cache-aside, pagination, and soft-delete filtering. Repositories extend this and get utilities for free while still writing Drizzle queries directly for complex operations.

- [ ] **Step 1: Write BaseRepository tests**

```typescript
// tests/unit/libs/common/database/base.repository.spec.ts
import { CacheService } from '../../../../libs/common/cache/cache.service';
import { BaseRepository } from '../../../../libs/common/database/base.repository';
import { PaginatedQuery } from '../../../../libs/common/database/pagination.dto';

// Create a concrete implementation for testing
class TestRepository extends BaseRepository {
  protected readonly cachePrefix = 'test';

  // Expose protected methods for testing
  public async testCached<T>(key: string, ttlMs: number, factory: () => Promise<T>): Promise<T> {
    return this.cached(key, ttlMs, factory);
  }

  public async testInvalidate(key: string): Promise<void> {
    return this.invalidate(key);
  }

  public testBuildPaginatedResponse<T>(items: T[], total: number, query: PaginatedQuery) {
    return this.buildPaginatedResponse(items, total, query);
  }
}

describe('BaseRepository', () => {
  let repo: TestRepository;
  let mockDb: any;
  let mockCache: jest.Mocked<CacheService>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = { select: jest.fn(), insert: jest.fn() };
    mockCache = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      getOrSet: jest.fn(),
    } as any;
    repo = new TestRepository(mockDb, mockCache);
  });

  describe('cached', () => {
    it('should return cached value with prefixed key', async () => {
      mockCache.getOrSet.mockResolvedValueOnce({ id: '1' });
      const factory = jest.fn();
      const result = await repo.testCached('key:1', 60_000, factory);
      expect(result).toEqual({ id: '1' });
      expect(mockCache.getOrSet).toHaveBeenCalledWith('test:key:1', 60_000, factory);
    });

    it('should call factory directly when no cache service', async () => {
      const repoNoCache = new TestRepository(mockDb, undefined);
      const factory = jest.fn().mockResolvedValueOnce('direct');
      const result = await repoNoCache.testCached('key', 60_000, factory);
      expect(result).toBe('direct');
      expect(factory).toHaveBeenCalledTimes(1);
    });
  });

  describe('invalidate', () => {
    it('should delete prefixed key from cache', async () => {
      mockCache.del.mockResolvedValueOnce(undefined);
      await repo.testInvalidate('key:1');
      expect(mockCache.del).toHaveBeenCalledWith('test:key:1');
    });

    it('should do nothing when no cache service', async () => {
      const repoNoCache = new TestRepository(mockDb, undefined);
      await expect(repoNoCache.testInvalidate('key')).resolves.not.toThrow();
    });
  });

  describe('buildPaginatedResponse', () => {
    it('should build response with correct metadata', () => {
      const query = Object.assign(new PaginatedQuery(), { page: 2, limit: 10 });
      const response = repo.testBuildPaginatedResponse(['a', 'b'], 25, query);
      expect(response.items).toEqual(['a', 'b']);
      expect(response.total).toBe(25);
      expect(response.page).toBe(2);
      expect(response.limit).toBe(10);
      expect(response.totalPages).toBe(3);
      expect(response.hasNextPage).toBe(true);
      expect(response.hasPreviousPage).toBe(true);
    });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx jest tests/unit/libs/common/database/base.repository.spec.ts --no-coverage
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create BaseRepository**

```typescript
// libs/common/database/base.repository.ts
import { Inject, Logger, Optional } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../infrastructure/database/tokens';
import { CacheService } from '../cache/cache.service';
import { PaginatedQuery, PaginatedResponse } from './pagination.dto';

export abstract class BaseRepository {
  protected readonly logger = new Logger(this.constructor.name);

  /**
   * Cache key prefix for this repository. Used to namespace cache keys.
   * Example: 'campaign', 'account', 'vote'
   */
  protected abstract readonly cachePrefix: string;

  constructor(
    @Inject(DRIZZLE_CONNECTION) protected readonly db: NodePgDatabase,
    @Optional() protected readonly cache?: CacheService
  ) {}

  /**
   * Cache-aside helper. Checks cache first, calls factory on miss, caches result.
   * Automatically prefixes key with this repository's cachePrefix.
   * When no CacheService is injected, calls factory directly (no-op cache).
   */
  protected async cached<T>(key: string, ttlMs: number, factory: () => Promise<T>): Promise<T> {
    const prefixedKey = `${this.cachePrefix}:${key}`;
    if (!this.cache) return factory();
    return this.cache.getOrSet<T>(prefixedKey, ttlMs, factory);
  }

  /**
   * Invalidate a cached key. Automatically prefixes with cachePrefix.
   */
  protected async invalidate(key: string): Promise<void> {
    await this.cache?.del(`${this.cachePrefix}:${key}`);
  }

  /**
   * Build a PaginatedResponse from query results.
   * Use this in repository methods that return paginated data.
   */
  protected buildPaginatedResponse<T>(
    items: T[],
    total: number,
    query: PaginatedQuery
  ): PaginatedResponse<T> {
    return new PaginatedResponse(items, total, query.page, query.limit);
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx jest tests/unit/libs/common/database/base.repository.spec.ts --no-coverage
```

Expected: PASS (all 5 tests)

- [ ] **Step 5: Commit**

```bash
git add libs/common/database/base.repository.ts tests/unit/libs/common/database/base.repository.spec.ts
git commit -m "feat(database): add BaseRepository with cache-aside and pagination helpers"
```

---

## Phase 3: Health Checks

### Task 8: Database and Redis Health Indicators

**Files:**

- Create: `libs/common/health/database.health.ts`
- Create: `libs/common/health/redis.health.ts`
- Create: `libs/common/health/health.module.ts`
- Create: `libs/common/health/health.controller.ts`
- Test: `tests/unit/libs/common/health/database.health.spec.ts`
- Test: `tests/unit/libs/common/health/redis.health.spec.ts`

Follows npo-migration-engine's health indicator pattern with @nestjs/terminus.

- [ ] **Step 1: Write database health indicator test**

```typescript
// tests/unit/libs/common/health/database.health.spec.ts
import { DatabaseHealthIndicator } from '../../../../libs/common/health/database.health';

describe('DatabaseHealthIndicator', () => {
  let indicator: DatabaseHealthIndicator;
  let mockDb: any;

  beforeEach(() => {
    mockDb = { execute: jest.fn() };
    indicator = new DatabaseHealthIndicator(mockDb);
  });

  it('should report healthy when SELECT 1 succeeds', async () => {
    mockDb.execute.mockResolvedValueOnce({ rows: [{ result: 1 }] });
    const result = await indicator.isHealthy('database');
    expect(result).toEqual({ database: { status: 'up' } });
  });

  it('should throw when query fails', async () => {
    mockDb.execute.mockRejectedValueOnce(new Error('Connection refused'));
    await expect(indicator.isHealthy('database')).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Write Redis health indicator test**

```typescript
// tests/unit/libs/common/health/redis.health.spec.ts
import { RedisHealthIndicator } from '../../../../libs/common/health/redis.health';

describe('RedisHealthIndicator', () => {
  let indicator: RedisHealthIndicator;
  let mockCache: any;

  beforeEach(() => {
    mockCache = { set: jest.fn(), get: jest.fn(), del: jest.fn() };
    indicator = new RedisHealthIndicator(mockCache);
  });

  it('should report healthy when cache set/get works', async () => {
    mockCache.set.mockResolvedValueOnce(undefined);
    mockCache.get.mockResolvedValueOnce('1');
    mockCache.del.mockResolvedValueOnce(undefined);
    const result = await indicator.isHealthy('redis');
    expect(result).toEqual({ redis: { status: 'up' } });
  });

  it('should throw when cache is unreachable', async () => {
    mockCache.set.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(indicator.isHealthy('redis')).rejects.toThrow();
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

```bash
npx jest tests/unit/libs/common/health/ --no-coverage
```

Expected: FAIL — modules not found.

- [ ] **Step 4: Create DatabaseHealthIndicator**

```typescript
// libs/common/health/database.health.ts
import { Injectable, Inject } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult, HealthCheckError } from '@nestjs/terminus';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../infrastructure/database/tokens';

@Injectable()
export class DatabaseHealthIndicator extends HealthIndicator {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    try {
      await this.db.execute(sql`SELECT 1`);
      return this.getStatus(key, true);
    } catch (err) {
      throw new HealthCheckError(
        'Database check failed',
        this.getStatus(key, false, { message: (err as Error).message })
      );
    }
  }
}
```

- [ ] **Step 5: Create RedisHealthIndicator**

```typescript
// libs/common/health/redis.health.ts
import { Injectable } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult, HealthCheckError } from '@nestjs/terminus';
import { CacheService } from '../cache/cache.service';

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  constructor(private readonly cache: CacheService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    try {
      const probe = `health:${Date.now()}`;
      await this.cache.set(probe, '1', 5_000);
      const val = await this.cache.get<string>(probe);
      await this.cache.del(probe);
      if (val !== '1') throw new Error('Cache read-back mismatch');
      return this.getStatus(key, true);
    } catch (err) {
      throw new HealthCheckError(
        'Redis check failed',
        this.getStatus(key, false, { message: (err as Error).message })
      );
    }
  }
}
```

- [ ] **Step 6: Create HealthModule and HealthController**

```typescript
// libs/common/health/health.module.ts
import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health.controller';
import { DatabaseHealthIndicator } from './database.health';
import { RedisHealthIndicator } from './redis.health';

@Module({
  imports: [TerminusModule],
  controllers: [HealthController],
  providers: [DatabaseHealthIndicator, RedisHealthIndicator],
})
export class HealthModule {}
```

```typescript
// libs/common/health/health.controller.ts
import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { DatabaseHealthIndicator } from './database.health';
import { RedisHealthIndicator } from './redis.health';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: DatabaseHealthIndicator,
    private readonly redis: RedisHealthIndicator
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.isHealthy('database'),
      () => this.redis.isHealthy('redis'),
    ]);
  }
}
```

- [ ] **Step 7: Run tests to verify they pass**

```bash
npx jest tests/unit/libs/common/health/ --no-coverage
```

Expected: PASS (all 4 tests)

- [ ] **Step 8: Commit**

```bash
git add libs/common/health/ tests/unit/libs/common/health/
git commit -m "feat(health): add database and Redis health indicators with /health endpoint"
```

---

## Phase 4: Wire Up and Decompose InfrastructureModule

### Task 9: Refactor InfrastructureModule

**Files:**

- Modify: `apps/api/src/app/modules/infrastructure/infrastructure.module.ts`
- Modify: `apps/api/src/app.module.ts`

Replace the monolithic InfrastructureModule with composed sub-modules. This is the integration point for everything built in Phases 1-3.

- [ ] **Step 1: Refactor InfrastructureModule to compose from sub-modules**

```typescript
// apps/api/src/app/modules/infrastructure/infrastructure.module.ts
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { DrizzleModule } from '../../../../../../libs/common/database/drizzle.module';
import { CacheModule } from '../../../../../../libs/common/cache/cache.module';
import { AuthRedisModule } from '../../../../../../libs/common/auth/auth-redis.module';
import { HealthModule } from '../../../../../../libs/common/health/health.module';
import { RabbitmqModule } from '../../../../../../libs/common/rabbitmq/rabbitmq.module';

@Module({
  imports: [
    DrizzleModule.forRoot({
      useFactory: (cfg: ConfigService) => {
        const pool = new Pool({ connectionString: cfg.get<string>('DATABASE_URL') });
        return drizzle(pool);
      },
      inject: [ConfigService],
    }),
    CacheModule.forRoot(),
    AuthRedisModule,
    RabbitmqModule,
    HealthModule,
  ],
  exports: [RabbitmqModule],
})
export class InfrastructureModule {}
```

- [ ] **Step 2: Verify AppModule imports InfrastructureModule**

Read `apps/api/src/app.module.ts` and confirm `InfrastructureModule` is already imported. No change needed if so — the sub-modules (DrizzleModule, CacheModule, AuthRedisModule) are all `@Global()` and will be available everywhere.

- [ ] **Step 3: Run the existing test suite to verify nothing broke**

```bash
npx jest --no-coverage 2>&1 | tail -20
```

Expected: All existing tests pass. If any fail due to the REDIS_CONNECTION symbol removal, they'll be fixed in Task 10.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/infrastructure/infrastructure.module.ts
git commit -m "refactor(infrastructure): decompose into DrizzleModule, CacheModule, AuthRedisModule, HealthModule"
```

---

### Task 10: Remove REDIS_CONNECTION from Tokens

**Files:**

- Modify: `infrastructure/database/tokens.ts`
- Modify: any file still importing `REDIS_CONNECTION` — these must migrate to `CacheService`

The ephemeral `REDIS_CONNECTION` symbol is replaced by `CacheService` from the `CacheModule`. Only `REDIS_AUTH_CONNECTION` remains as a direct ioredis token.

- [ ] **Step 1: Find all files importing REDIS_CONNECTION**

```bash
grep -rn "REDIS_CONNECTION" apps/ libs/ infrastructure/ --include="*.ts" | grep -v "REDIS_AUTH_CONNECTION" | grep -v node_modules
```

Document each file and determine if it should use CacheService or stays with raw Redis (only auth operations stay raw).

- [ ] **Step 2: Update tokens.ts**

Remove `REDIS_CONNECTION` export. Keep `REDIS_AUTH_CONNECTION`.

```typescript
// infrastructure/database/tokens.ts
export const DRIZZLE_CONNECTION = Symbol('DRIZZLE_CONNECTION');
export const RABBITMQ_CONNECTION = Symbol('RABBITMQ_CONNECTION');
export const REDIS_AUTH_CONNECTION = Symbol('REDIS_AUTH_CONNECTION');

export const EXCHANGE = {
  INGEST_RAW: 'ingest.raw',
  INGEST_VALID: 'ingest.valid',
  ANALYSIS_FANOUT: 'analysis.fanout',
  ANALYSIS_READY: 'analysis.ready',
  ANALYSIS_COMPLETE: 'analysis.complete',
  ALERTS_TRIGGER: 'alerts.trigger',
  QUARANTINE: 'quarantine',
  DLQ_QUARANTINE: 'dlq.quarantine',
  MODEL_EVENTS: 'model.events',
  DELETION: 'dissipate.deletion',
} as const;
```

- [ ] **Step 3: Migrate api-key.resolver.ts to CacheService**

The ApiKeyResolver currently uses raw `redis.get()`/`redis.set()`. Migrate to `CacheService.getOrSet()`:

```typescript
// apps/api/src/app/modules/collector-auth/resolvers/api-key.resolver.ts
import { Injectable, Inject } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';
import { CollectorMetaDto, CollectorTier } from '../dto/collector-meta.dto';
import { sql } from 'drizzle-orm';

const API_KEY_CACHE_TTL_MS = 60_000; // 60 seconds

const TRUST_TIER_MAP: Record<string, CollectorTier> = {
  unverified: 'free',
  provisional: 'free',
  trusted: 'pro',
  verified: 'analyst',
  institutional: 'enterprise',
};

@Injectable()
export class ApiKeyResolver {
  constructor(
    private readonly cache: CacheService,
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase
  ) {}

  async resolve(rawKey: string): Promise<CollectorMetaDto | null> {
    return this.cache.getOrSet<CollectorMetaDto | null>(
      `apikey:${rawKey}`,
      API_KEY_CACHE_TTL_MS,
      () => this.resolveFromDb(rawKey)
    );
  }

  private async resolveFromDb(rawKey: string): Promise<CollectorMetaDto | null> {
    const rows = await this.db.execute<{
      collector_id: string;
      trust_tier: string;
      trust_score: number;
      active: boolean;
    }>(
      sql`SELECT collector_id, trust_tier, trust_score, active
          FROM collectors
          WHERE collector_hash = ${rawKey} AND deleted_at IS NULL
          LIMIT 1`
    );

    const row = (rows as any).rows?.[0];
    if (!row || !row.active) return null;

    return {
      collector_id: row.collector_id,
      tier: TRUST_TIER_MAP[row.trust_tier] ?? 'free',
      trust_score: row.trust_score,
    };
  }
}
```

- [ ] **Step 4: Migrate observation-dedup.checker.ts to CacheService**

```typescript
// apps/api/src/app/modules/observation/dedup/observation-dedup.checker.ts
import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { CacheService } from '../../../../../../../libs/common/cache/cache.service';
import { EventRepository } from '../repositories/event.repository';

export interface DedupResult {
  isDuplicate: boolean;
  contentHash: string;
}

const DEDUP_TTL_MS = 86_400_000; // 24 hours

@Injectable()
export class ObservationDedupChecker {
  constructor(
    private readonly cache: CacheService,
    private readonly eventRepo: EventRepository
  ) {}

  async check(
    platform: string,
    platformAuthorId: string,
    platformPostId: string
  ): Promise<DedupResult> {
    const contentHash = createHash('sha256')
      .update(`${platform}:${platformAuthorId}:${platformPostId}`)
      .digest('hex');
    const cacheKey = `dedup:${contentHash}`;

    const cached = await this.cache.get<string>(cacheKey);
    if (cached !== undefined) {
      return { isDuplicate: true, contentHash };
    }

    const existing = await this.eventRepo.findByPayloadHash(contentHash);
    await this.cache.set(cacheKey, '1', DEDUP_TTL_MS);

    return { isDuplicate: existing !== null, contentHash };
  }
}
```

- [ ] **Step 5: Migrate any remaining REDIS_CONNECTION usages**

Search again and migrate each file. The rate limiter (`collector-rate-limiter.ts`) uses Redis sorted sets — this is a specialized pattern that can't use CacheService. It needs its own Redis connection or should continue using the cache store's underlying ioredis client. Evaluate and decide at this step — if the rate limiter needs sorted set commands, keep a `REDIS_RATELIMIT_CONNECTION` or extract the ioredis client from cache-manager.

For the privacy service (`privacy.service.ts`), migrate DSAR tracking to CacheService since it's simple key-value with TTL.

- [ ] **Step 6: Run full test suite**

```bash
npx jest --no-coverage 2>&1 | tail -20
```

Expected: All tests pass.

- [ ] **Step 7: Commit**

```bash
git add infrastructure/database/tokens.ts apps/api/src/app/modules/collector-auth/resolvers/api-key.resolver.ts apps/api/src/app/modules/observation/dedup/observation-dedup.checker.ts
git commit -m "refactor(redis): migrate ephemeral cache from raw ioredis to CacheService"
```

---

## Phase 5: Repository Migration

### Task 11: Migrate AuthAccountRepository to BaseRepository

**Files:**

- Modify: `apps/api/src/app/modules/auth/auth-account.repository.ts`

This is the simplest repository — demonstrates the pattern before tackling complex ones.

- [ ] **Step 1: Refactor to extend BaseRepository**

```typescript
// apps/api/src/app/modules/auth/auth-account.repository.ts
import { Injectable, Optional } from '@nestjs/common';
import { scrypt, randomBytes, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { eq } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { CacheService } from '../../../../../../libs/common/cache/cache.service';
import { dashboardUsers } from '../../../../../../infrastructure/database/schema/dashboard-users.schema';

type DashboardUser = typeof dashboardUsers.$inferSelect;

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;
const ACCOUNT_CACHE_TTL_MS = 120_000; // 2 minutes

@Injectable()
export class AuthAccountRepository extends BaseRepository {
  protected readonly cachePrefix = 'auth-account';

  async findByEmail(email: string): Promise<DashboardUser | null> {
    return this.cached(`email:${email}`, ACCOUNT_CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(dashboardUsers)
        .where(eq(dashboardUsers.email, email))
        .limit(1);
      return row ?? null;
    });
  }

  async findById(id: string): Promise<DashboardUser | null> {
    return this.cached(`id:${id}`, ACCOUNT_CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(dashboardUsers)
        .where(eq(dashboardUsers.id, id))
        .limit(1);
      return row ?? null;
    });
  }

  async verifyPassword(userId: string, password: string): Promise<boolean> {
    const [row] = await this.db
      .select({ password_hash: dashboardUsers.password_hash })
      .from(dashboardUsers)
      .where(eq(dashboardUsers.id, userId))
      .limit(1);
    if (!row) return false;

    const parts = row.password_hash.split(':');
    const salt = parts[0]!;
    const hash = parts[1]!;
    const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
    return timingSafeEqual(Buffer.from(hash, 'hex'), derivedKey);
  }

  async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(32).toString('hex');
    const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
    return `${salt}:${derivedKey.toString('hex')}`;
  }
}
```

Note: The constructor is inherited from BaseRepository. NestJS resolves `DRIZZLE_CONNECTION` and `CacheService` via the decorators on the base class. The `@Optional()` on CacheService means it works even if CacheModule isn't imported (e.g., in tests).

- [ ] **Step 2: Run existing auth tests**

```bash
npx jest --no-coverage --testPathPattern="auth" 2>&1 | tail -20
```

Expected: PASS (if tests exist) or no test files found.

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/app/modules/auth/auth-account.repository.ts
git commit -m "refactor(auth): extend BaseRepository in AuthAccountRepository with cache-aside"
```

---

### Task 12: Migrate CampaignRepository to BaseRepository with Pagination

**Files:**

- Modify: `apps/api/src/app/modules/dashboard/campaign/campaign.repository.ts`

This is the most complex repository — uses pagination, filtering, sorting, and raw SQL. Demonstrates how BaseRepository pagination works.

- [ ] **Step 1: Refactor to extend BaseRepository**

```typescript
// apps/api/src/app/modules/dashboard/campaign/campaign.repository.ts
import { Injectable } from '@nestjs/common';
import { sql, eq, and, gte, lte, asc, desc } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import {
  PaginatedQuery,
  PaginatedResponse,
} from '../../../../../../../libs/common/database/pagination.dto';
import { campaigns } from '../../../../../../../infrastructure/database/schema/campaigns.schema';

type Campaign = typeof campaigns.$inferSelect;

export interface CampaignFilters {
  status?: string;
  platform?: string;
  created_after?: string;
  created_before?: string;
  min_confidence?: number;
  sort_by?: string;
  sort_dir?: string;
}

const SORT_COLUMNS: Record<string, any> = {
  confidence: campaigns.confidence_score,
  created_at: campaigns.created_at,
  updated_at: campaigns.updated_at,
} as const;

const CAMPAIGN_CACHE_TTL_MS = 30_000; // 30 seconds

@Injectable()
export class CampaignRepository extends BaseRepository {
  protected readonly cachePrefix = 'campaign';

  async findCampaigns(
    pagination: PaginatedQuery,
    filters: CampaignFilters
  ): Promise<PaginatedResponse<Campaign>> {
    const sortCol = SORT_COLUMNS[filters.sort_by ?? 'created_at'] ?? campaigns.created_at;
    const orderFn = filters.sort_dir === 'asc' ? asc : desc;

    const conditions: any[] = [];
    if (filters.status) conditions.push(eq(campaigns.state, filters.status as any));
    if (filters.platform) conditions.push(sql`${filters.platform} = ANY(${campaigns.platforms})`);
    if (filters.created_after)
      conditions.push(gte(campaigns.created_at, new Date(filters.created_after)));
    if (filters.created_before)
      conditions.push(lte(campaigns.created_at, new Date(filters.created_before)));
    if (filters.min_confidence !== undefined)
      conditions.push(gte(campaigns.confidence_score, String(filters.min_confidence)));

    const where =
      conditions.length > 0
        ? conditions.length === 1
          ? conditions[0]
          : and(...conditions)
        : undefined;

    const baseQuery = where
      ? this.db.select().from(campaigns).where(where)
      : this.db.select().from(campaigns);

    const rows = await (baseQuery as any)
      .orderBy(orderFn(sortCol))
      .limit(pagination.limit)
      .offset(pagination.skip);

    const [countRow] = where
      ? await this.db
          .select({ count: sql<number>`count(*)::int` })
          .from(campaigns)
          .where(where)
      : await this.db.select({ count: sql<number>`count(*)::int` }).from(campaigns);

    return this.buildPaginatedResponse(rows, countRow?.count ?? 0, pagination);
  }

  async findCampaignById(id: string): Promise<Campaign | null> {
    return this.cached(`id:${id}`, CAMPAIGN_CACHE_TTL_MS, async () => {
      const [row] = await this.db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
      return row ?? null;
    });
  }

  async transitionCampaignState(
    id: string,
    newState: string,
    _dto: object,
    actorId: string
  ): Promise<Campaign> {
    const now = new Date();
    const [updated] = await this.db
      .update(campaigns)
      .set({
        state: newState as any,
        state_changed_at: now,
        analyst_id: actorId,
        updated_at: now,
      })
      .where(eq(campaigns.id, id))
      .returning();

    await this.invalidate(`id:${id}`);
    return updated!;
  }

  async findCampaignsAwaitingGuardianVote(guardianId: string): Promise<Campaign[]> {
    const result = await this.db.execute(sql`
      SELECT c.*
      FROM campaigns c
      WHERE c.state IN ('detected', 'under_review')
        AND c.id NOT IN (
          SELECT gv.campaign_id
          FROM guardian_votes gv
          WHERE gv.guardian_pseudonym = ${guardianId}
        )
      ORDER BY c.confidence_score DESC, c.created_at ASC
    `);
    return result.rows as unknown as Campaign[];
  }
}
```

Note: `findCampaigns` now takes a `PaginatedQuery` + `CampaignFilters` instead of a flat params object. The controller will need a minor update to construct these separately. `transitionCampaignState` invalidates the cache after mutation.

- [ ] **Step 2: Run tests**

```bash
npx jest --no-coverage --testPathPattern="campaign" 2>&1 | tail -20
```

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/app/modules/dashboard/campaign/campaign.repository.ts
git commit -m "refactor(campaign): extend BaseRepository, add pagination and cache-aside"
```

---

### Task 13: Migrate GuardianVoteRepository to BaseRepository

**Files:**

- Modify: `apps/api/src/app/modules/dashboard/guardian/guardian-vote.repository.ts`

- [ ] **Step 1: Refactor to extend BaseRepository**

```typescript
// apps/api/src/app/modules/dashboard/guardian/guardian-vote.repository.ts
import { Injectable } from '@nestjs/common';
import { sql, eq } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../../libs/common/database/base.repository';
import { guardianVotes } from '../../../../../../../infrastructure/database/schema/guardian-votes.schema';
import { campaigns } from '../../../../../../../infrastructure/database/schema/campaigns.schema';

type Campaign = typeof campaigns.$inferSelect;

export interface RecordVoteParams {
  campaign_id: string;
  guardianId: string;
  vote: 'confirm' | 'reject';
  rationale: string;
  bridging_score: number;
}

@Injectable()
export class GuardianVoteRepository extends BaseRepository {
  protected readonly cachePrefix = 'guardian-vote';

  async findCampaign(campaignId: string): Promise<Campaign | null> {
    return this.cached(`campaign:${campaignId}`, 30_000, async () => {
      const [row] = await this.db
        .select()
        .from(campaigns)
        .where(eq(campaigns.id, campaignId))
        .limit(1);
      return row ?? null;
    });
  }

  async findGuardianBridgingScore(guardianId: string): Promise<number> {
    const result = await this.db.execute(sql`
      SELECT COALESCE(
        (SELECT AVG(bridging_score_at_review)
         FROM guardian_votes
         WHERE guardian_pseudonym = ${guardianId}
           AND bridging_score_at_review IS NOT NULL),
        0.5
      )::real AS bridging_score
    `);
    return (result.rows[0] as any)?.bridging_score ?? 0.5;
  }

  async recordVote(params: RecordVoteParams): Promise<{ vote_id: string }> {
    const [row] = await this.db
      .insert(guardianVotes)
      .values({
        campaign_id: params.campaign_id,
        guardian_pseudonym: params.guardianId,
        decision: params.vote,
        confidence_annotation: null,
        bridging_score_at_review: params.bridging_score,
      })
      .returning({ vote_id: guardianVotes.vote_id });

    await this.invalidate(`campaign:${params.campaign_id}`);
    return row!;
  }

  async findVotesForCampaign(
    campaignId: string
  ): Promise<Array<{ vote: 'confirm' | 'reject'; bridging_score: number; guardianId: string }>> {
    const rows = await this.db
      .select({
        vote: guardianVotes.decision,
        bridging_score: guardianVotes.bridging_score_at_review,
        guardianId: guardianVotes.guardian_pseudonym,
      })
      .from(guardianVotes)
      .where(eq(guardianVotes.campaign_id, campaignId));

    return rows.map((r) => ({
      vote: r.vote as 'confirm' | 'reject',
      bridging_score: r.bridging_score ?? 0.5,
      guardianId: r.guardianId,
    }));
  }

  async transitionCampaignState(
    campaignId: string,
    newState: string,
    actorId: string
  ): Promise<void> {
    const now = new Date();
    await this.db
      .update(campaigns)
      .set({
        state: newState as any,
        state_changed_at: now,
        analyst_id: actorId,
        updated_at: now,
      })
      .where(eq(campaigns.id, campaignId));

    await this.invalidate(`campaign:${campaignId}`);
  }
}
```

- [ ] **Step 2: Run tests**

```bash
npx jest --no-coverage --testPathPattern="guardian" 2>&1 | tail -20
```

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/app/modules/dashboard/guardian/guardian-vote.repository.ts
git commit -m "refactor(guardian): extend BaseRepository with cache-aside and invalidation"
```

---

### Task 14: Update Service and Controller Signatures for Pagination

**Files:**

- Modify: `apps/api/src/app/modules/dashboard/campaign/campaign.service.ts`
- Modify: any controller that calls `findCampaigns`

The CampaignRepository now accepts `PaginatedQuery` + `CampaignFilters` instead of the old flat `FindCampaignsParams`. Services and controllers need to pass these correctly.

- [ ] **Step 1: Read and update campaign.service.ts**

Read the current service to see how it calls `findCampaigns`. Update it to pass `PaginatedQuery` and `CampaignFilters` separately. The controller should construct a `PaginatedQuery` from query params `page` and `page_size`, and pass remaining filters as `CampaignFilters`.

- [ ] **Step 2: Read and update the campaign controller**

Add `PaginatedQuery` to the controller's query parameters using `@Query()` with validation pipe.

- [ ] **Step 3: Run tests**

```bash
npx jest --no-coverage 2>&1 | tail -20
```

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/dashboard/campaign/
git commit -m "refactor(campaign): update service and controller for PaginatedQuery"
```

---

## Phase 6: Remaining Repository Migration

### Task 15: Migrate Remaining API Repositories

**Files (each extends BaseRepository):**

- `apps/api/src/app/modules/dashboard/accounts/accounts.repository.ts`
- `apps/api/src/app/modules/dashboard/alerts/alerts.repository.ts`
- `apps/api/src/app/modules/dashboard/network/network.repository.ts`
- `apps/api/src/app/modules/dashboard/stats/stats.repository.ts`
- `apps/api/src/app/modules/observation/repositories/observation.repository.ts`
- `apps/api/src/app/modules/observation/repositories/event.repository.ts`
- Any other repository files found via `grep -rn "extends.*Injectable" apps/api --include="*.repository.ts"`

For each repository:

- [ ] **Step 1: Read the file and determine cache strategy**
  - Identify which methods benefit from caching (read-heavy, rarely changing)
  - Identify which methods should invalidate cache (mutations)
  - Choose appropriate TTLs based on data freshness requirements:
    - Accounts: 120s (scores update periodically)
    - Alerts: 30s (time-sensitive)
    - Stats: 60s (aggregate data, slightly stale is OK)
    - Network: 120s (graph relationships, stable)

- [ ] **Step 2: Extend BaseRepository, add cachePrefix, wrap reads with cached(), add invalidate() calls to mutations**

Follow the exact same pattern as Tasks 11-13:

- Add `extends BaseRepository`
- Remove `@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase` from constructor (inherited)
- Add `protected readonly cachePrefix = '<name>';`
- Wrap `findById`-style methods with `this.cached()`
- Add `this.invalidate()` after mutations

- [ ] **Step 3: Run tests after each file**

```bash
npx jest --no-coverage 2>&1 | tail -20
```

- [ ] **Step 4: Commit after each repository (or batch similar ones)**

```bash
git commit -m "refactor(<module>): extend BaseRepository in <RepoName>"
```

---

### Task 16: Migrate Analysis Pipeline Repositories

**Files:**

- `apps/analysis-pipeline/src/infrastructure/infrastructure.module.ts`
- `apps/analysis-pipeline/src/**/*.repository.ts` or `*-repo.drizzle.ts`

The analysis pipeline has its own InfrastructureModule. It needs:

1. Its InfrastructureModule refactored to use `DrizzleModule.forRoot()` (same pattern as API)
2. Its repositories extended from `BaseRepository`
3. CacheModule import added (analysis pipeline currently has no Redis — decide if caching helps here)

- [ ] **Step 1: Refactor analysis-pipeline InfrastructureModule**

```typescript
// Follow same pattern as Task 9 but for the analysis pipeline
```

- [ ] **Step 2: Migrate each repository**

Follow the same pattern as Task 15. Note: analysis pipeline repos use `.drizzle.ts` suffix — rename to `.repository.ts` for consistency with the project convention.

- [ ] **Step 3: Run tests**

```bash
npx jest --no-coverage 2>&1 | tail -20
```

- [ ] **Step 4: Commit**

```bash
git commit -m "refactor(analysis-pipeline): extend BaseRepository, standardize file naming"
```

---

## Phase 7: Verification

### Task 17: Full Integration Verification

- [ ] **Step 1: Run the full test suite**

```bash
npx jest --no-coverage
```

All tests must pass.

- [ ] **Step 2: Start the API dev server and verify health endpoint**

```bash
npm run start:dev -- --filter=api
```

Then in another terminal:

```bash
curl http://localhost:3000/health | jq .
```

Expected: `{ "status": "ok", "info": { "database": { "status": "up" }, "redis": { "status": "up" } } }`

- [ ] **Step 3: Verify existing API endpoints still work**

Test a few key endpoints manually:

- `POST /auth/login`
- `GET /dashboard/campaigns`
- `GET /dashboard/campaigns/:id`

- [ ] **Step 4: Verify cache behavior**

```bash
# Call an endpoint twice and check Redis for cached keys
redis-cli KEYS "*campaign*"
redis-cli KEYS "*auth-account*"
```

Expected: Cache keys with the repository prefixes appear after the first request.

- [ ] **Step 5: Commit any final fixes**

```bash
git add -A
git commit -m "chore: final integration fixes for abstraction layer"
```

---

## Summary

| Phase                         | Tasks       | What it delivers                                          |
| ----------------------------- | ----------- | --------------------------------------------------------- |
| 1: Infrastructure             | Tasks 1-5   | DrizzleModule, CacheModule, CacheService, AuthRedisModule |
| 2: Base Abstractions          | Tasks 6-7   | PaginatedQuery/Response, BaseRepository                   |
| 3: Health Checks              | Task 8      | /health endpoint with DB + Redis indicators               |
| 4: Wire Up                    | Tasks 9-10  | Decomposed InfrastructureModule, REDIS_CONNECTION retired |
| 5: Repository Migration (API) | Tasks 11-14 | Auth, Campaign, Guardian repos on BaseRepository          |
| 6: Remaining Repos            | Tasks 15-16 | All remaining repos migrated                              |
| 7: Verification               | Task 17     | Full integration test pass                                |

**Estimated effort:** 5-7 days (vs. 20-27 days for a full TypeORM migration)

**Risk areas:**

- Rate limiter uses Redis sorted sets — needs special handling (Task 10, Step 5)
- Analysis pipeline may not benefit from caching — evaluate in Task 16
- Cache invalidation on mutations must be thorough to avoid stale reads
