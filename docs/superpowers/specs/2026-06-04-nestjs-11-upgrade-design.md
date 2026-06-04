# NestJS 10 → 11 Upgrade — Design (DRAFT)

**Status:** DRAFT — awaiting user batch approval alongside specs for A (toolchain), B (Drizzle removal), C (structure cleanup), D (service refactor). User decisions (per audit doc Section 6, 2026-06-04 update): Q1 = NestJS 11 mandatory (this sub-project is in scope), Q2 = fan out all 5, Q3 = per-sub-project branch, Q4 = dashboard full scope.

**Sub-project ID:** E (per gap-audit decomposition)
**Goal:** Move the monorepo from NestJS 10.4.22 to NestJS 11.x across every TypeScript workspace, including `@nestjs/*` sibling packages with v11-compatible releases, with zero runtime regressions in the four backend apps (`api`, `analysis-pipeline`, `websocket-gateway`, plus the `infrastructure` workspace package) and zero test-suite drift in `libs/`.

**Standards refs:** `~/.claude/coding-standards/PACKAGE-JSON-STANDARDS.md` (exact versions only), `NESTJS-STANDARDS-FULL.md` ("latest stable" framing satisfied by v11).

**Integration order vs other sub-projects (per audit Section 6 update):** A merges FIRST (enforcement), **E merges SECOND** so B/C/D refactors land on the Nest 11 baseline rather than churning twice. This is the only way to avoid a second mass touch of every `*.module.ts` after the structural work in B/C completes.

---

## 1. Why this second (after A, before B/C/D)

The naive read of the gap audit had E marked "optional, last." User Q1 = Yes flipped it to mandatory, and the practical ordering constraint is:

- **E touches every package** that imports `@nestjs/*` (10 workspace package.jsons, two app `main.ts` files, every `*.module.ts`). If E lands AFTER D, every service split D produces gets re-edited to absorb v11 breaking-change deltas (Reflector return type, dynamic-module identity, Logger API). Double diff churn, double review cost.
- **E must land AFTER A** because the v11 jump tightens `@typescript-eslint/*` requirements (peer-dep on `typescript >=5.4` and ESLint 9 plugins assume TS-ESLint 8.x). A pins those tools; E relies on the pins being green before bumping.
- **B (Drizzle removal) AFTER E** because Drizzle removal touches `websocket-gateway`, which already has the largest `@nestjs/*` peer-dep surface (microservices + websockets + platform-socket.io). Doing E first means B's rewrite of `drizzle-db.service.ts` happens against the final Nest 11 DI contract.

---

## 2. Scope (in / out)

### In scope

1. Root `pnpm.overrides`: bump every `@nestjs/*` entry to v11.x (specific versions in §4).
2. Per-workspace `package.json` updates: every `@nestjs/*` `dependencies` and `devDependencies` entry across `apps/api`, `apps/analysis-pipeline`, `apps/websocket-gateway`, `infrastructure`, `libs/common`, `libs/crypto`, `libs/queues`, `libs/domain`. (Note: `libs/crypto`, `libs/queues`, `libs/domain` carry no `@nestjs/*` deps today — verified via Read; they remain untouched.)
3. Peer-dep bumps that v11 requires: `class-validator` (overrides + libs/common), `class-transformer` (overrides + libs/common), `rxjs` (overrides), `reflect-metadata` (overrides + every app).
4. `@nestjs/cache-manager` migration from v2 + `cache-manager-redis-yet` to v3 + Keyv-style stores (affects `libs/common/src/cache/cache.module.ts` — see §6.4 for the exact rewrite).
5. Runtime sweep: explicit verification of breaking-change items mapped in §6 against this codebase, with disposition `AFFECTS US` / `DOES NOT AFFECT US` / `RUNTIME CHECK REQUIRED`.
6. Per-app validation matrix: `pnpm typecheck`, `pnpm lint` (using A's config), `pnpm test`, `pnpm test:e2e` where present, plus boot smoke test (`node dist/main.js` reaches "listening on" log line) for each of the three Nest apps.

### Out of scope (handled by other sub-projects)

- Drizzle removal → B.
- Directory renames (`infrastructure/` collision) → C.
- Service splits (`rabbitmq.service.ts`, etc.) → D.
- ESLint/Prettier config → A. E uses the config A ships.
- Dashboard React refactor → A (lint rules) + D (component splits). E does not touch dashboard code at all.
- TypeScript major version jump (already at 5.8.3 per A) → A.
- TypeORM major version → out of scope; `@nestjs/typeorm` is already on v11.0.1 in the overrides block (pre-emptive bump prior to the user goal landing). E confirms this is correct and leaves `typeorm` at 0.3.30.

---

## 3. Inventory: every `@nestjs/*` reference in the monorepo

Verified by `grep "@nestjs" apps/*/package.json libs/*/package.json infrastructure/package.json package.json` (executed during research). Comprehensive list:

### Root `package.json`

- `@nestjs/testing` (devDeps): `10.4.22`
- `@nestjs/typeorm` (devDeps): `11.0.1` — **already on v11**
- `pnpm.overrides`:
  - `@nestjs/common`: `10.4.22`
  - `@nestjs/core`: `10.4.22`
  - `@nestjs/platform-fastify`: `10.4.22`
  - `@nestjs/platform-express`: `10.4.22`
  - `@nestjs/typeorm`: `11.0.1` — already v11
  - `@nestjs/config`: `3.3.0`
  - `@nestjs/terminus`: `10.3.0`

### `apps/api/package.json`

Dependencies: `@nestjs/common 10.4.22`, `@nestjs/config 3.3.0`, `@nestjs/core 10.4.22`, `@nestjs/jwt 10.2.0`, `@nestjs/passport 10.0.3`, `@nestjs/platform-fastify 10.4.22`, `@nestjs/schedule 4.1.2`, `@nestjs/swagger 8.1.1`, `@nestjs/terminus 10.3.0`, `@nestjs/throttler 5.2.0`, `@nestjs/typeorm 11.0.1`.
DevDeps: `@nestjs/testing 10.4.22`.

### `apps/analysis-pipeline/package.json`

Dependencies: `@nestjs/common 10.4.22`, `@nestjs/config 3.3.0`, `@nestjs/core 10.4.22`, `@nestjs/platform-express 10.4.22`, `@nestjs/typeorm 11.0.1`.
DevDeps: `@nestjs/testing 10.4.22`.

### `apps/websocket-gateway/package.json`

Dependencies: `@nestjs/common 10.4.22`, `@nestjs/core 10.4.22`, `@nestjs/microservices 10.4.22`, `@nestjs/platform-express 10.4.22`, `@nestjs/platform-socket.io 10.4.22`, `@nestjs/websockets 10.4.22`.
DevDeps: `@nestjs/testing 10.4.22`.

### `libs/common/package.json` (`peerDependencies`)

`@nestjs/cache-manager 2.3.0`, `@nestjs/common 10.4.22`, `@nestjs/config 3.3.0`, `@nestjs/core 10.4.22`, `@nestjs/passport 10.0.3`, `@nestjs/terminus 10.3.0`, `@nestjs/throttler 5.2.0`, `@nestjs/typeorm 11.0.1`.

### `infrastructure/package.json` (`peerDependencies`)

`@nestjs/config 3.3.0`, `@nestjs/typeorm 11.0.1`.

### `libs/crypto`, `libs/queues`, `libs/domain`

No `@nestjs/*` references. **Untouched by E.**

### `apps/api/package.json` also pulls (not `@nestjs/*` but relevant)

`@nestjs/cache-manager 2.3.0` is NOT directly listed in `apps/api` `package.json` but is pulled transitively via `libs/common` peer-dep. Confirmed via `grep -rln "redisStore\|CacheModule"` returning `apps/api/src/app/modules/infrastructure/infrastructure.module.ts` which imports from `@dissipate/common/cache/cache.module`.

**Total distinct `@nestjs/*` packages in the monorepo:** 15
(`common`, `core`, `config`, `testing`, `platform-express`, `platform-fastify`, `platform-socket.io`, `jwt`, `passport`, `schedule`, `swagger`, `terminus`, `throttler`, `typeorm`, `cache-manager`, `microservices`, `websockets` — counting `cache-manager`, `microservices`, `websockets` as additions on top of overrides). 17 if `microservices`/`websockets`/`cache-manager` are counted separately. Either way, all 17 must be reviewed.

---

## 4. Target versions (v11-compatible matrix)

All versions below are exact (PACKAGE-JSON-STANDARDS.md compliance). Selection rule: pick the most recent v11.x release line at spec-write time; pin during implementation by reading `npm view <pkg> versions --json` and choosing the highest stable.

| Package                      | Current                              | Target (v11 line)                                  | Notes                                                     |
| ---------------------------- | ------------------------------------ | -------------------------------------------------- | --------------------------------------------------------- |
| `@nestjs/common`             | `10.4.22`                            | `11.x.x` (latest stable)                           | Core peer-dep shift documented in §5                      |
| `@nestjs/core`               | `10.4.22`                            | `11.x.x`                                           | Module-resolution algorithm change — §6.2                 |
| `@nestjs/platform-fastify`   | `10.4.22`                            | `11.x.x`                                           | Brings Fastify v5 — §6.3                                  |
| `@nestjs/platform-express`   | `10.4.22`                            | `11.x.x`                                           | Brings Express v5 — §6.1                                  |
| `@nestjs/platform-socket.io` | `10.4.22`                            | `11.x.x`                                           | Used by `websocket-gateway` only                          |
| `@nestjs/microservices`      | `10.4.22`                            | `11.x.x`                                           | Used by `websocket-gateway` only                          |
| `@nestjs/websockets`         | `10.4.22`                            | `11.x.x`                                           | Used by `websocket-gateway` only                          |
| `@nestjs/testing`            | `10.4.22`                            | `11.x.x`                                           | Test bootstrap parity; affects spec helpers               |
| `@nestjs/typeorm`            | `11.0.1`                             | `11.0.1` (no change)                               | Pre-bumped; sanity-check during impl                      |
| `@nestjs/config`             | `3.3.0`                              | `4.x.x` (peer-deps `@nestjs/common ^11`)           | Breaking change: `ConfigService.get` strict typing — §6.5 |
| `@nestjs/terminus`           | `10.3.0`                             | `11.x.x`                                           | Health-check API parity expected                          |
| `@nestjs/throttler`          | `5.2.0`                              | `6.x.x` (peer `@nestjs/common ^11`)                | Storage adapter interface tightened — §6.6                |
| `@nestjs/schedule`           | `4.1.2`                              | `5.x.x` (peer `@nestjs/common ^11`)                | CronJob API parity expected                               |
| `@nestjs/swagger`            | `8.1.1`                              | `11.x.x` (versioning aligns with core in v11 line) | DocumentBuilder unchanged for our usage                   |
| `@nestjs/jwt`                | `10.2.0`                             | `11.x.x`                                           | `jsonwebtoken` peer-dep may bump                          |
| `@nestjs/passport`           | `10.0.3`                             | `11.x.x`                                           | Strategy lifecycle unchanged                              |
| `@nestjs/cache-manager`      | `2.3.0` (transitive via libs/common) | `3.x.x`                                            | **BREAKING — see §6.4**                                   |

### Peer-dependency target floor (per Nest 11 announcement)

| Peer                | Current pin                                   | v11 floor            | Target pin          |
| ------------------- | --------------------------------------------- | -------------------- | ------------------- |
| `class-validator`   | `0.14.1` (overrides), `0.14.2` (root devDeps) | `>=0.14.0`           | `0.14.2` repo-wide  |
| `class-transformer` | `0.5.1`                                       | `>=0.5.1`            | `0.5.1` (no change) |
| `rxjs`              | `7.8.1` (overrides), `7.8.2` (root deps)      | `>=7.8.0`            | `7.8.2` repo-wide   |
| `reflect-metadata`  | `0.2.2`                                       | `>=0.2.0`            | `0.2.2` (no change) |
| Node                | `>=22` (engines)                              | `>=20` per v11 docs  | `>=22` (no change)  |
| `typescript`        | `5.8.3` (post-A)                              | `>=5.4` per v11 docs | `5.8.3` (no change) |

**Action:** Drop the `class-validator: 0.14.1` line from `pnpm.overrides` (root devDeps already at 0.14.2; standardise on 0.14.2 everywhere). Drop the `rxjs: 7.8.1` line; standardise on 0.14.2 / 7.8.2 — confirm during implementation by sampling root resolutions.

---

## 5. Override block: before / after

### Before (current root `package.json` lines 48–63)

```json
"pnpm": {
  "overrides": {
    "@types/pg": "8.11.11",
    "pg": "8.14.1",
    "@nestjs/common": "10.4.22",
    "@nestjs/core": "10.4.22",
    "@nestjs/platform-fastify": "10.4.22",
    "@nestjs/platform-express": "10.4.22",
    "@nestjs/typeorm": "11.0.1",
    "@nestjs/config": "3.3.0",
    "@nestjs/terminus": "10.3.0",
    "class-validator": "0.14.1",
    "class-transformer": "0.5.1",
    "rxjs": "7.8.1",
    "typeorm": "0.3.30"
  }
}
```

### After (target)

```json
"pnpm": {
  "overrides": {
    "@types/pg": "8.11.11",
    "pg": "8.14.1",
    "@nestjs/common": "11.<minor>.<patch>",
    "@nestjs/core": "11.<minor>.<patch>",
    "@nestjs/platform-fastify": "11.<minor>.<patch>",
    "@nestjs/platform-express": "11.<minor>.<patch>",
    "@nestjs/platform-socket.io": "11.<minor>.<patch>",
    "@nestjs/microservices": "11.<minor>.<patch>",
    "@nestjs/websockets": "11.<minor>.<patch>",
    "@nestjs/testing": "11.<minor>.<patch>",
    "@nestjs/typeorm": "11.0.1",
    "@nestjs/config": "4.<minor>.<patch>",
    "@nestjs/terminus": "11.<minor>.<patch>",
    "@nestjs/throttler": "6.<minor>.<patch>",
    "@nestjs/schedule": "5.<minor>.<patch>",
    "@nestjs/swagger": "11.<minor>.<patch>",
    "@nestjs/jwt": "11.<minor>.<patch>",
    "@nestjs/passport": "11.<minor>.<patch>",
    "@nestjs/cache-manager": "3.<minor>.<patch>",
    "class-validator": "0.14.2",
    "class-transformer": "0.5.1",
    "rxjs": "7.8.2",
    "typeorm": "0.3.30"
  }
}
```

Implementation step: replace `<minor>.<patch>` placeholders with the highest stable values via `npm view @nestjs/<pkg> versions --json` AT THE TIME the implementation worktree opens, not at spec time. Document the exact versions chosen in the PR description and lockfile.

Per-workspace `package.json` files in §3 get their `@nestjs/*` entries rewritten to the same exact versions chosen for the overrides. Per `PACKAGE-JSON-STANDARDS.md`, overrides do not relieve workspaces of needing the exact same pin — drift only "happens to work" via hoisting.

---

## 6. Breaking-change disposition map

Each item from the official `docs.nestjs.com/migration-guide` (verified via context7 query at spec-write time) is mapped to one of: **AFFECTS US** (codepath touched, requires source change), **DOES NOT AFFECT US** (codepath audited and absent), **RUNTIME CHECK REQUIRED** (cannot be ruled out via grep; needs validation during implementation).

### 6.1 Express v5 wildcard route syntax (`@Get('users/*')` → `@Get('users/*splat')`)

- **Disposition:** DOES NOT AFFECT US.
- **Evidence:** `grep -rE "@(Get|Post|Put|Delete|Patch|All)\\(['\\\"][^'\\\"]*\\*['\\\"]" apps libs` returned zero hits. Furthermore, `apps/api/src/main.ts` uses `FastifyAdapter` (line 5, 54-56), so Express v5 path-matching changes are not in the request path for the only `apps/api` route surface.
- **Apps using platform-express at runtime:** `apps/analysis-pipeline/src/main.ts` and `apps/websocket-gateway/src/main.ts`. Both audited — no wildcard route decorators present.

### 6.2 Express v5 middleware wildcard registration (`forRoutes('*')` → `forRoutes('{*splat}')`)

- **Disposition:** DOES NOT AFFECT US.
- **Evidence:** `grep -rln "MiddlewareConsumer\\|configure(" --include="*.module.ts"` returned zero results in apps/libs. No `forRoutes` calls anywhere.

### 6.3 Express v5 query parser default change (`extended` → `simple`)

- **Disposition:** DOES NOT AFFECT US for `apps/api` (Fastify). **RUNTIME CHECK REQUIRED** for `apps/analysis-pipeline` and `apps/websocket-gateway` (both pull `@nestjs/platform-express`).
- **Action:** During implementation, audit all controller `@Query()` usages in those two apps. If any consume nested objects/arrays from query strings, add `app.set('query parser', 'extended')` in their `main.ts`. Spot-check during phase 2 of the validation matrix.

### 6.4 `@nestjs/cache-manager` v2 → v3 — Keyv-based stores

- **Disposition:** **AFFECTS US — HIGHEST-IMPACT BREAKING CHANGE FOR THIS CODEBASE.**
- **Affected file:** `libs/common/src/cache/cache.module.ts` lines 1–64.
  - Currently imports `redisStore` from `cache-manager-redis-yet` (line 4).
  - Currently passes `{ store: await redisStore({ url: redisUrl }), ttl: ... }` (line 54).
- **v11 contract** (per migration guide):
  ```ts
  CacheModule.registerAsync({
    useFactory: async () => ({
      stores: [new KeyvRedis('redis://localhost:6379')],
    }),
  });
  ```
- **Required source change:**
  1. Replace `cache-manager-redis-yet` dep with `@keyv/redis` in `apps/api/package.json` (line 77 currently).
  2. Replace `redisStore` import with `KeyvRedis` from `@keyv/redis`.
  3. Replace factory return body: `{ stores: [new KeyvRedis(redisUrl)], ttl: ... }`.
  4. Update `libs/common/peerDependencies` to bump `@nestjs/cache-manager` to `3.x`.
- **Downstream:** `apps/api/src/app/modules/infrastructure/infrastructure.module.ts` imports the CacheModule unchanged (`CacheModule.forRoot()` on line 13). No call-site change needed if the public API of `CacheService` is preserved.
- **TTL semantics:** `cache-manager` v6 (the version `@nestjs/cache-manager` v3 wraps) standardises TTL on milliseconds. Current code on line 55 already multiplies by 1000 (`cfg.get<number>('CACHE_DEFAULT_TTL', 300) * 1000`). Audit unit-test fixtures during impl to confirm no second multiplier exists.

### 6.5 `@nestjs/config` v3 → v4 — `ConfigService.get` strict typing

- **Disposition:** **RUNTIME CHECK REQUIRED.**
- **Reason:** v4 of `@nestjs/config` tightens the return type of `ConfigService.get(key)` when no default is provided, returning `T | undefined` strictly. Codebase has 60+ `configService.get<string>(...)` calls. Some pass defaults (safe), some do not.
- **Evidence:** `apps/api/src/main.ts` line 61: `configService.get<string>('NODE_ENV') ?? 'development'` — already nullish-coalesced, safe.
- **Action:** During implementation, run `pnpm typecheck` after the version bump. Surface every unsafe call site, add `?? <default>` or `getOrThrow`. Track as part of the per-app validation matrix.

### 6.6 `@nestjs/throttler` v5 → v6 — Storage adapter interface

- **Disposition:** **RUNTIME CHECK REQUIRED.**
- **Affected files:** Any custom `ThrottlerStorage` impl. `grep -rln "ThrottlerStorage\\|ThrottlerModule"` to be run during impl.
- **Current usage:** `apps/api/package.json` only; pulled by `app.module.ts` via standard `ThrottlerModule.forRoot([])`. No custom storage adapter expected. Confirm during impl.

### 6.7 Module-resolution algorithm change (dynamic modules now identified by object reference, not opaque hash)

- **Disposition:** **RUNTIME CHECK REQUIRED — TEST-SUITE RISK.**
- **Reason:** Per migration guide: "Dynamic modules are now identified using object references instead of unique opaque keys." Production code that imports `CacheModule.forRoot()` twice from different modules will get TWO instances under v11, not one (under v10 the deep-hash deduplicated).
- **Audit targets:**
  - `libs/common/src/cache/cache.module.ts` — calls `NestCacheModule.registerAsync({ ... })` inside `forRoot()`. Imported by `apps/api/src/app/modules/infrastructure/infrastructure.module.ts` ONCE. Single import path — likely safe but verify.
  - `apps/api/src/database.module.ts` — `TypeOrmModule.forRoot(ormOptions())` (line 51). Single import in `InfrastructureModule`. Verify nothing imports `DatabaseModule` a second time.
  - `RabbitmqModule`, `RedisModule`, `HealthModule` — all imported once in `InfrastructureModule`. Verify.
- **Test-suite impact:** Per migration guide, integration tests may need `Test.createTestingModule({ ... }).overrideProvider(...)` rewrites OR opt back into "deep-hash" algorithm via the documented escape hatch (TBD: document the exact API call during impl — guide references it but specific call not retrieved by context7 query).

### 6.8 `Reflector` return type — `getAllAndOverride` now `T | undefined`, `getAllAndMerge` returns object for single-object entries

- **Disposition:** **AFFECTS US — SHALLOW TYPE FIXES.**
- **Affected files (grep verified):**
  - `apps/api/src/app/modules/auth/guards/role.guard.ts:11`
  - `libs/common/src/guards/jwt-auth.guard.ts:19`
  - `libs/common/src/guards/roles.guard.ts:11`
  - `libs/common/src/guards/tier.guard.ts:43`, `:49`
- **Required source change:** Each call site needs to handle `undefined` in its truthy check. Current code already does (`if (!requiredRoles) return true;` style — verified by reading `role.guard.ts:11` context). TypeScript may surface new strict-null errors at the call-site assignment line. Add explicit `?? ...defaults...` or `if (foo === undefined)` guards as the typechecker flags them.
- **Test fixtures:** Five test files mock `getAllAndOverride` with `vi.fn().mockReturnValue(undefined)` etc. — already handling the new return shape, no fixture changes needed.

### 6.9 Logger API changes (e.g., new `fatal()` level, JSON logger option)

- **Disposition:** DOES NOT AFFECT US (no behaviour break).
- **Evidence:** `grep -rn "Logger\\.\\|this\\.logger\\.\\|new Logger"` shows only `.log`, `.warn`, `.error`, `.debug` calls. No `.fatal()` invocations. The new `fatal` level is additive — existing `.error` calls keep working.

### 6.10 Fastify v5 platform changes (Fastify v4 → v5 under `@nestjs/platform-fastify` v11)

- **Disposition:** **RUNTIME CHECK REQUIRED for `apps/api`.**
- **Reason:** `apps/api/src/main.ts` (line 5, line 54-56) bootstraps with `FastifyAdapter`. Also registers `@fastify/helmet` (line 72) and `@fastify/cookie` (line 77). Both must be on a Fastify v5-compatible major:
  - `@fastify/helmet` — pinned at `11.1.1` in `apps/api/package.json`. Fastify v5 requires `@fastify/helmet >=12`. **Bump required.**
  - `@fastify/cookie` — pinned at `9.3.1`. Fastify v5 requires `@fastify/cookie >=10`. **Bump required.**
  - `@fastify/static` — pinned at `7.0.4`. Fastify v5 requires `@fastify/static >=8`. **Bump required.**
  - `@fastify/swagger` — pinned at `9.7.0`. Fastify v5 requires `@fastify/swagger >=9`. Possibly already compatible — verify.
  - `@fastify/swagger-ui` — pinned at `5.2.6`. Verify v5 compat.
  - `fastify` — pinned at `4.28.1`. Bump to `5.x` exact version.
- **Action:** Add a "Fastify ecosystem bump" sub-task within E's implementation phase. This is in scope because it is FORCED by E and would break the build if deferred.

### 6.11 NodeJS minimum version

- **Disposition:** DOES NOT AFFECT US.
- **Evidence:** Root `package.json` line 45 already pins `engines.node >= 22.0.0`. Dockerfile.dev uses `node:22-alpine`. v11 requires Node >= 20; we are above.

### 6.12 `class-validator` / `class-transformer` peer-dep

- **Disposition:** ALIGNMENT ONLY (no source code change).
- **Action:** Bump overrides per §4 table.

### 6.13 `rxjs` peer-dep

- **Disposition:** ALIGNMENT ONLY.
- **Action:** Bump overrides per §4 table. No `rxjs` operator usage in app code appears to use removed APIs (no `toPromise()` deprecation warnings would trigger at v7.8.2 → unchanged).

### 6.14 `reflect-metadata`

- **Disposition:** DOES NOT AFFECT US.
- **Evidence:** Already at `0.2.2` everywhere; v11 floor is 0.2.0.

### 6.15 Microservices / WebSockets transport adapter changes

- **Disposition:** **RUNTIME CHECK REQUIRED** for `apps/websocket-gateway`.
- **Reason:** `@nestjs/microservices` v11 and `@nestjs/platform-socket.io` v11 bring `socket.io` v4 → potentially v4.x newer minor. Confirm `socket.io: 4.7.5` (current) is compatible with the v11 platform package's peer-dep range during impl.

### 6.16 Testing module (`@nestjs/testing`)

- **Disposition:** **RUNTIME CHECK REQUIRED.**
- **Reason:** Test-builder API surface tightened in v11 for `useFactory` + `inject` typing. Existing `Test.createTestingModule(...)` calls compile-check should surface any drift.

---

## 7. Coordination with peer sub-projects

### Coordination with A (Toolchain Hardening)

- A's `@typescript-eslint/*` pin (8.32.0 per audit Section 2.4) is compatible with Nest 11's TS >=5.4 floor. No version bump back-pressure.
- A's `eslint --fix` autofix policy (per A spec §5) MUST run AFTER E lands, OR E must include its own `lint:fix` pass post-bump, because the v11 `Reflector` type-narrow may introduce new lint warnings (unused `|| true` branches, etc.).
- **Decision:** E re-runs `pnpm lint:fix` as the last implementation step before opening the PR. The autofix delta lands in the same E PR.

### Coordination with B (Drizzle Removal)

- B rewrites `apps/websocket-gateway/src/db/drizzle-db.service.ts` to TypeORM. B opens AFTER E so it uses the v11 `@nestjs/typeorm` DI contract. No conflict — different files.
- E does NOT touch `drizzle.config.ts` or any Drizzle-importing file.

### Coordination with C (Structure Cleanup)

- C may rename `infrastructure/` to `libs/persistence`. This rename touches every import path that says `@dissipate/infrastructure`. E's `package.json` edits include the workspace-name reference (e.g., `apps/api/package.json` lines 13, 47, 50). E and C MUST NOT race on the same `package.json` files.
- **Decision:** E ships first (per audit Section 6 integration order). C rebases onto post-E `main`.

### Coordination with D (Service Refactor)

- D's targets (`rabbitmq.service.ts`, `x-auth.service.ts`, `auth.service.ts`, `tweet-sync.service.ts`, `observation.ingestion.ts`) all use `@Injectable()` and constructor DI. If E's module-resolution algorithm change (§6.7) introduces double-instantiation bugs in any of these, D inherits the cleanup.
- **Decision:** E completes runtime verification (§9) BEFORE D opens. Any §6.7 fallout lands in E.

---

## 8. Implementation plan (ordered)

The plan is intentionally fine-grained because every step is reversible by `git checkout`. No "and then run all the things" macro-steps.

### Phase 1 — Pre-flight (no source edits)

1. Open isolated worktree per global CLAUDE.md (audit Q3 default): `refactor/nest-11-upgrade` off clean `main`.
2. Read the live `npm view @nestjs/<pkg> versions --json` for all 17 packages. Capture exact versions in a comment block at the top of the PR description.
3. Confirm `apps/dashboard` has NO `@nestjs/*` imports (it's a Vite React app — verified during research, no `package.json` entry). Skip dashboard entirely.

### Phase 2 — Override block bump

4. Edit root `package.json` overrides per §5. Stage only this file.
5. Run `pnpm install`. Lockfile changes. Inspect — no unexpected major bumps elsewhere.
6. Run `pnpm typecheck` from root. Capture errors. Expected errors: (a) `@nestjs/cache-manager` type drift in `libs/common/src/cache/cache.module.ts`, (b) `Reflector.getAllAndOverride` return-type narrowings (5 files per §6.8), (c) potentially `ConfigService.get` strictness (§6.5).

### Phase 3 — Cache module rewrite

7. Edit `libs/common/src/cache/cache.module.ts` per §6.4. Replace `redisStore` import + factory body.
8. Edit `apps/api/package.json`: replace `cache-manager-redis-yet` with `@keyv/redis` at an exact v11-compatible version.
9. Edit `libs/common/package.json` peerDeps: `@nestjs/cache-manager: 3.x.x`.
10. Run `pnpm install`, `pnpm typecheck`. Errors in cache flow should clear.

### Phase 4 — Per-workspace package.json bumps

11. For each of `apps/api`, `apps/analysis-pipeline`, `apps/websocket-gateway`, `infrastructure`, `libs/common`: rewrite `@nestjs/*` entries to the v11 versions chosen in step 2. Use `-E` semantics (no `^`/`~`).
12. Run `pnpm install` after each workspace edit; commit per-workspace.

### Phase 5 — Fastify ecosystem (apps/api)

13. Bump `fastify`, `@fastify/helmet`, `@fastify/cookie`, `@fastify/static`, `@fastify/swagger`, `@fastify/swagger-ui` to Fastify v5-compatible majors per §6.10.
14. Run `pnpm typecheck` in `apps/api`. Fix any `FastifyAdapter`/`NestFastifyApplication` type drift in `apps/api/src/main.ts`.

### Phase 6 — Reflector & ConfigService cleanups (§6.5, §6.8)

15. For each file flagged by `pnpm typecheck`, add `?? <default>` or `getOrThrow` per the type narrowing.
16. For Reflector guards, add explicit `undefined` handling if not already nullish-checked.

### Phase 7 — Runtime smoke & test matrix (§9)

17. Run the full verification matrix (§9).

### Phase 8 — Lint pass

18. `pnpm lint:fix` repo-wide (per A's tooling).
19. Hand-resolve any remaining warnings introduced by v11 type changes.

### Phase 9 — PR

20. Open PR with: full version table, evidence log from §9, the `npm view` capture from step 2, and explicit "BREAKING CHANGES MAPPED" appendix sourced from §6.

---

## 9. Verification matrix

Done definition for sub-project E:

| Workspace                | `pnpm typecheck` | `pnpm lint`                               | `pnpm test`                  | `pnpm test:e2e`               | Boot smoke                                    |
| ------------------------ | ---------------- | ----------------------------------------- | ---------------------------- | ----------------------------- | --------------------------------------------- |
| `apps/api`               | exits 0          | exits 0                                   | exits 0                      | exits 0 (Fastify v5 path)     | `node dist/main` logs "listening on 3000"     |
| `apps/analysis-pipeline` | exits 0          | exits 0                                   | exits 0                      | n/a (no e2e suite)            | `node dist/main` reaches RabbitMQ connect log |
| `apps/websocket-gateway` | exits 0          | exits 0                                   | exits 0                      | covered by `test:integration` | `node dist/main` reaches socket.io listen log |
| `infrastructure`         | exits 0          | exits 0 (no lint script today; A may add) | n/a                          | n/a                           | n/a (lib pkg)                                 |
| `libs/common`            | exits 0          | exits 0                                   | exits 0 (incl. cache module) | n/a                           | n/a                                           |
| `libs/crypto`            | exits 0          | exits 0                                   | exits 0                      | n/a                           | n/a                                           |
| `libs/queues`            | exits 0          | exits 0                                   | exits 0                      | n/a                           | n/a                                           |
| `libs/domain`            | exits 0          | exits 0                                   | exits 0                      | n/a                           | n/a                                           |

Plus the following codebase-specific checks tied to §6 dispositions:

- [ ] **§6.4 cache-module rewrite:** unit-test `CacheService.get/set` against `KeyvRedis` against a real Redis (testcontainers) — confirms TTL semantics and round-trip.
- [ ] **§6.5 ConfigService strictness:** zero `ConfigService.get` calls without either a default or `getOrThrow`. Enforce via grep at end of phase 7.
- [ ] **§6.7 module-resolution:** boot each app twice (cold + warm) — verify no "MultipleInstancesOfCacheModule" warning in logs. If detected, surface the dynamic-module identity-sharing pattern described in the migration guide.
- [ ] **§6.10 Fastify v5:** integration test that hits `GET /docs` (Swagger UI) returns 200, that `Set-Cookie` headers from auth flow are signed correctly, and that helmet CSP header set is identical between v4 and v5 runs.

Failing any row in the table OR any checkbox above blocks merge of E.

---

## 10. Risks & rollback

| Risk                                                                                                       | Likelihood                      | Impact                         | Mitigation                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@nestjs/cache-manager` v3 introduces a TTL semantic mismatch with existing Redis keys (ms vs s)           | Medium                          | Cache misses spike post-deploy | Validate against testcontainers Redis in phase 7. Flush prod cache on deploy as part of the runbook entry.                                        |
| Fastify ecosystem `@fastify/*` v5 bumps surface a transitive plugin incompatibility                        | Medium                          | API does not boot              | Each plugin bumped + smoke-tested individually; revert per-plugin if blocked.                                                                     |
| Module-resolution algorithm change (§6.7) creates a duplicate-instance bug in a path not surfaced by tests | Low                             | Subtle prod regression         | Boot-smoke logs reviewed in phase 7; if uncertain, opt into the documented "deep-hash" escape hatch as a transitional measure and file follow-up. |
| `@nestjs/config` v4 type strictness floods typecheck with errors                                           | High (count), Low (effort each) | Slows phase 6                  | Budget +0.5 session for the type-fix sweep.                                                                                                       |
| Lockfile churn collides with other in-flight worktrees (A, B, C, D running in parallel per Q2 fan-out)     | High                            | Merge conflicts                | Per audit Section 6 integration order, E merges before B/C/D; A's PR closes first. Rebase order is deterministic.                                 |

**Rollback:** Single revert of E's PR restores Nest 10. Lockfile rollback is captured by the same revert (pnpm regenerates).

---

## 11. Open questions inside E (user input needed before implementation)

In addition to audit Q1–Q4 (all answered):

1. **Module-resolution algorithm fallback:** If §6.7 surfaces a duplicate-instance bug post-bump, prefer (a) refactoring to share a variable per the migration guide, or (b) the "deep-hash" escape hatch as a transitional measure? Recommendation: (a). Escape hatches accumulate; the variable-sharing pattern is the future-proof one.
2. **Cache TTL migration:** During deploy, do we flush all Redis keys to avoid v2/v3 TTL-format mismatch? Recommendation: yes; the cache is a soft cache, not a source of truth.
3. **Fastify v5 plugin majors:** Pin every `@fastify/*` to the lowest v5-compatible major (conservative) or the latest (best fixes, more delta)? Recommendation: latest, since A's pre-commit and Verification matrix will surface regressions.
4. **`@nestjs/swagger` versioning:** v11 aligns to the core line — does the user want OpenAPI 3.1 output (v11 feature) or stay on 3.0? Recommendation: 3.0 for parity with existing tooling; revisit in a follow-up.

---

## 12. Out-of-scope confirmations

For clarity on what E does **not** do:

- E does NOT remove Drizzle (B).
- E does NOT rename `infrastructure/` (C).
- E does NOT split or rename any service (D).
- E does NOT add new ESLint rules; it uses A's config.
- E does NOT touch `apps/dashboard` (no `@nestjs/*` deps).
- E does NOT touch Python `services/`.
- E does NOT change TypeORM minor (`0.3.30`) — out of v11 scope.
- E does NOT introduce TODOs (per global CLAUDE.md operational rule). Every code change is final.

---

## 13. Approval gate

Per brainstorming skill, this draft is presented for user review alongside the A/B/C/D drafts. The user must:

1. Approve §4 target version matrix (or specify alternate floors).
2. Answer the 4 open questions in §11.
3. Confirm §6.7 (module-resolution) escape-hatch policy.
4. Approve §9 verification matrix as the merge gate.

On approval, this draft is renamed (remove DRAFT suffix), committed, and the workflow proceeds to `superpowers:writing-plans` per the brainstorming skill terminal state. Implementation runs in an isolated worktree per audit Q3.

---

## 12. Self-Review Patches (2026-06-04)

Cross-spec self-review surfaced two BLOCKERS and one SHOULD-FIX that E owns. The items below take precedence over §5 and §6.7 where they conflict.

### 12.1 Preserve A's `pnpm.overrides` entries (BLOCKER 3 resolution)

E's §5 "after" block as drafted only enumerates the 17 `@nestjs/*` lines. The PR MUST preserve every override A added or kept. The full post-E `pnpm.overrides` block MUST include AT MINIMUM:

```json
"pnpm": {
  "overrides": {
    "typescript": "5.8.3",
    "vitest": "3.2.2",
    "@types/pg": "8.11.11",
    "pg": "8.14.1",
    "typeorm": "0.3.30",
    "class-validator": "0.14.1",
    "class-transformer": "0.5.1",
    "rxjs": "<set by E plan — Nest 11 may require >= 7.8.x>",
    "@nestjs/common": "11.<x.y>",
    "@nestjs/core": "11.<x.y>",
    "@nestjs/platform-fastify": "11.<x.y>",
    "@nestjs/platform-express": "11.<x.y>",
    "@nestjs/typeorm": "<11.x — verify compatibility>",
    "@nestjs/config": "<4.x — Nest 11 alignment>",
    "@nestjs/terminus": "<11.x>",
    "@nestjs/cache-manager": "<3.x — see §6.10 Keyv rewrite>"
    /* any other @nestjs/* that ships with A's lockfile state */
  }
}
```

Before merging E, run `git diff main..refactor/nestjs-11-upgrade -- package.json` and confirm every key present in `main`'s overrides is still present in the after-state (possibly with a new version, never removed). CI step: a script that compares `Object.keys(beforeOverrides)` ⊂ `Object.keys(afterOverrides)`.

### 12.2 Module-resolution escape hatch (BLOCKER 5 resolution)

§6.7 references an unspecified Nest 11 escape-hatch API. Before E's implementation begins, the implementer MUST:

1. Open the official Nest 11 migration guide at https://docs.nestjs.com/migration-guide and locate the exact API call (likely `ModuleRef.resolve` with `strict: false` or `each: true`, or `@Module({ ... })` dynamic-module deep-hash opt-in).
2. Document the API call inline in this spec before any code changes.
3. If the migration guide does not document a clean escape hatch, the implementer MUST:
   - Build a minimal reproduction of the dynamic-module identity issue against the current codebase
   - Use the reproduction to determine empirically whether the issue affects us
   - If yes and no clean API exists, the fallback is to refactor the affected dynamic modules to use static `forRoot({...})` shapes; document the affected modules and time cost in this spec before approving E.

E's PR cannot land until §6.7 is concretized.

### 12.3 Fastify v5 ecosystem bumps — keep folded in E, isolate commit (SHOULD-FIX confirmation)

Self-review proposed potentially splitting Fastify v5 into "sub-project F." Decision: KEEP folded in E because `@nestjs/platform-fastify@11` peer-deps Fastify v5 and the split would fail dep resolution. To preserve reviewability, the Fastify v4→v5 bump (all six `@fastify/*` packages + `fastify` itself) MUST be a single isolated commit within E's PR, separable for revert. E's rollback plan (§10) MUST include: "if Fastify v5 ecosystem causes runtime failures we cannot resolve in-PR, revert the Fastify-ecosystem commit and switch `apps/api` to `@nestjs/platform-express` for the duration; spawn a follow-up sub-project F for the Fastify migration."

### 12.4 Coordination with D on `auth.service.ts`

E touches `apps/api/src/app/modules/auth/auth.service.ts` (Reflector null-handling). D later splits the same file. E's PR MUST land with the null-handling additions clearly identified (commit message + comment markers like `// E §6.5: nullish-default for Nest 11 Reflector`) so D can preserve them during the split. See D §11.2 for the receiving end.
