# Dissipate Browser Extension — Structural Refactor

**Date:** 2026-06-02
**Status:** Draft (awaiting user review)
**Scope:** Deep refactor of `/extension/` — directory structure, naming, SQL/migration extraction, decomposition of god-files. No behavior change. No monorepo type sharing in this pass.

---

## 1. Problem

The extension code under `/extension/src/` has accumulated structural debt:

- **No clear separation** between code, database schema, and SQL. Schema is a multi-line template literal inside `LocalSQLiteStore.initialize()`; column additions are ad-hoc `ALTER TABLE` calls in `runMigrations()`. No `.sql` files exist.
- **God-files**: `background/message-router.ts` (590 LOC), `content-scripts/shield-overlay.ts` (632 LOC), `background/shield-ws.ts` (422 LOC), `background/config.manager.ts` (279 LOC). Each mixes multiple responsibilities.
- **48 raw `chrome.storage.local.get/set` calls** scattered across background files with no typed wrappers, no schema validation, no namespacing.
- **Naming drift**: `.repo.ts`, `.manager.ts`, `.store.ts`, and no-suffix files used inconsistently. No file-naming or import-ordering lint rules.
- **Flat content-scripts directory**: 11 files mixing DOM observation, state, networking, parsing, and UI with no sub-grouping.
- **Duplicated code**: `dp-noise.ts` exists at both `background/dp-noise.ts` and `shared/crypto/dp-noise.ts` (near-identical implementations, only one is used).
- **Dead code**: `workers/pipeline.worker.ts` is referenced in `vite.config.ts` but never instantiated.
- **No docs**: no `README.md` or `ARCHITECTURE.md` inside `/extension/`.

## 2. Goals

1. Establish **feature-vertical modules** (`modules/<name>/`) as the primary organizing unit, each self-contained with a public `index.ts`.
2. Extract **storage as a cross-cutting concern** (`storage/sqlite/` and `storage/kv/`) with proper schema/migration directories and typed `chrome.storage` namespaces.
3. Decompose the four hot-spot files into well-bounded units of single responsibility.
4. Apply **consistent naming conventions** for files, folders, classes, message types, SQL identifiers, and storage keys. Enforce via ESLint.
5. Introduce a **thin message router** (`messaging/router.ts`, ~50 LOC) with module-owned handler registration. Inter-module calls go through the router; no direct cross-module imports.
6. Treat `platform/` (twitter, future-reddit/bluesky) as an axis orthogonal to feature modules.
7. Add `README.md` and `ARCHITECTURE.md` to `/extension/`.

## 3. Non-Goals

- No behavior change. Public message surface and on-disk schema are preserved.
- No migration tooling for installed users: extension is pre-launch (data-wipe is acceptable). Baseline migration is a fresh `CREATE TABLE`.
- No monorepo type sharing in this pass — extension remains standalone. (Deferred to a later refactor.)
- No removal or replacement of `wa-sqlite`, Vite, `@crxjs`, or Vitest.
- No multi-platform implementation work — only the structural boundaries are prepared.

## 4. Constraints

- **Pre-launch / dev-only data**: existing OPFS SQLite databases and `chrome.storage` state may be dropped during the migration. No backfill code is required.
- **MV3 service-worker model** preserved: no architectural change to entry points.
- **Two-stage Vite build** preserved: `vite.interceptor.config.ts` keeps producing the MAIN-world IIFE.
- **Multi-platform is aspirational, not imminent**: platform boundaries are designed but the only implementation is `twitter/`.

## 5. Architecture

### 5.1 Top-Level Directory Layout

```
extension/
├── manifest.json
├── manifest.firefox.json
├── vite.config.ts
├── vite.interceptor.config.ts
├── vitest.config.ts
├── eslint.config.ts                # NEW — enforces naming + import boundaries
├── README.md                       # NEW
├── ARCHITECTURE.md                 # NEW
├── icons/
├── _locales/
├── tests/
└── src/
    ├── entry/
    │   ├── service-worker.ts
    │   ├── content-scripts/
    │   │   ├── x-feed.ts
    │   │   ├── x-interceptor.ts
    │   │   └── dashboard-bridge.ts
    │   └── popup/
    │       ├── popup.html
    │       └── popup.ts
    │
    ├── modules/
    │   ├── observations/
    │   ├── shield/
    │   ├── sync/
    │   ├── config/
    │   └── diagnostics/
    │
    ├── platform/
    │   ├── platform.contract.ts
    │   ├── platform.registry.ts
    │   └── twitter/
    │       ├── twitter.adapter.ts
    │       ├── twitter.selectors.ts
    │       └── twitter.api-parser.ts
    │
    ├── storage/
    │   ├── sqlite/
    │   │   ├── driver.ts
    │   │   ├── schema/             # source-of-truth declarations (docs/tests only)
    │   │   │   ├── accounts.sql
    │   │   │   ├── observations.sql
    │   │   │   └── debug_identity_map.sql
    │   │   ├── migrations/         # append-only, ordered, executed at runtime
    │   │   │   ├── 0001_baseline.sql
    │   │   │   └── README.md
    │   │   └── migration-runner.ts
    │   └── kv/
    │       ├── kv.contract.ts
    │       ├── local-area.ts
    │       ├── session-area.ts
    │       └── namespaces/
    │           ├── auth-keys.kv.ts
    │           ├── shield-cache.kv.ts
    │           ├── upload-queue.kv.ts
    │           └── tier-state.kv.ts
    │
    ├── shared/
    │   ├── crypto/                 # hmac, key derivation, dp-noise (single copy)
    │   ├── types/
    │   ├── validation/
    │   └── util/
    │
    └── messaging/
        ├── envelope.ts
        ├── router.ts
        └── handler-registry.ts
```

### 5.2 Import Boundaries

Enforced by `eslint-plugin-boundaries` (or equivalent custom rule):

| Layer                                        | May import from                                                                                       |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `shared/`, `messaging/envelope.ts`           | nothing else in `src/`                                                                                |
| `storage/`                                   | `shared/` only                                                                                        |
| `platform/`                                  | `shared/` only                                                                                        |
| `messaging/router.ts`, `handler-registry.ts` | `shared/`, `messaging/envelope.ts`                                                                    |
| `modules/<X>/`                               | `shared/`, `storage/`, `platform/`, `messaging/`, internals of `modules/<X>/` — **not other modules** |
| `entry/`                                     | everything (composition root)                                                                         |

Cross-module communication uses the message router (see §5.4), not direct imports.

### 5.3 Module Structure (uniform across the five)

Each `modules/<name>/`:

```
index.ts            # public API: exports + defineHandlers() — only file importable by other modules/entry
types.ts            # types internal to this module
handlers.ts         # message handlers registered with the router
*.ts                # implementation files (one responsibility per file)
__tests__/
```

#### `modules/observations/`

| File                  | Responsibility                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------- |
| `collector.ts`        | Reads DOM via the active platform adapter; produces `RawObservation`.                         |
| `hasher.ts`           | HMAC-hashes post/author IDs and text.                                                         |
| `dp-noise.ts`         | Applies Laplace noise to engagement counts (uses primitive from `shared/crypto/dp-noise.ts`). |
| `observation.repo.ts` | SQLite read/write for `observations` and `accounts`.                                          |
| `upload.ts`           | Sends `ENQUEUE_UPLOAD` message to `sync` module.                                              |
| `handlers.ts`         | `COLLECT_OBSERVATION`, `GET_OBSERVATION_STATS`.                                               |

#### `modules/shield/`

| File                  | Responsibility                                                       |
| --------------------- | -------------------------------------------------------------------- |
| `score-cache.ts`      | In-memory + KV-backed cache (from `shield-cache.ts`).                |
| `feed-observer.ts`    | MutationObserver lifecycle on feed (from `shield-overlay.ts`).       |
| `overlay-renderer.ts` | DOM writes for hide/blur/warn (from `shield-overlay.ts`).            |
| `score-sync.ts`       | Pulls scores via `sync` module; decodes shield-specific WS payloads. |
| `audit.ts`            | Audit logging for shield decisions (from `shield-audit.ts`).         |
| `handlers.ts`         | `GET_SHIELD_DECISION`, `SHIELD_FEEDBACK`, etc.                       |

#### `modules/sync/`

| File              | Responsibility                                                            |
| ----------------- | ------------------------------------------------------------------------- |
| `ws-client.ts`    | WebSocket transport: connect, reconnect, heartbeat (from `shield-ws.ts`). |
| `upload-queue.ts` | Persistent queue backed by `upload-queue.kv.ts`.                          |
| `api-client.ts`   | REST calls; attaches auth from `config` via message.                      |
| `handlers.ts`     | `ENQUEUE_UPLOAD`, `FORCE_FLUSH`.                                          |

#### `modules/config/`

| File               | Responsibility                                                                        |
| ------------------ | ------------------------------------------------------------------------------------- |
| `key-manager.ts`   | HMAC key generation + retrieval (from `key-store.ts` + parts of `config.manager.ts`). |
| `auth.ts`          | JWT handling.                                                                         |
| `tier.ts`          | Tier read/write + change events.                                                      |
| `runtime-flags.ts` | Debug toggles, feature flags.                                                         |
| `handlers.ts`      | `GET_CONFIG`, `SET_TIER`, `ROTATE_KEYS`.                                              |

#### `modules/diagnostics/`

| File                 | Responsibility                      |
| -------------------- | ----------------------------------- |
| `stats-collector.ts` | Roll-up for popup display.          |
| `audit-log.ts`       | Append-only event log.              |
| `handlers.ts`        | `GET_DEBUG_STATS`, `GET_AUDIT_LOG`. |

### 5.4 Messaging — Router & Handler Registry

**Today**: `message-router.ts` is a 590-LOC `switch` over `MessageEnvelope.type`, calling 8+ files and updating badge/broadcast/storage-estimate inline.

**Refactor**: Router becomes a ~50-LOC dispatcher with no domain knowledge.

```ts
// modules/shield/handlers.ts
import { defineHandlers } from '@/messaging/handler-registry';

export const shieldHandlers = defineHandlers({
  GET_SHIELD_DECISION: async (msg, ctx) => {
    /* ... */
  },
  SHIELD_FEEDBACK: async (msg, ctx) => {
    /* ... */
  },
});
```

```ts
// entry/service-worker.ts (composition root)
import { router } from '@/messaging/router';
import { shieldHandlers } from '@/modules/shield';
import { observationHandlers } from '@/modules/observations';
import { syncHandlers } from '@/modules/sync';
import { configHandlers } from '@/modules/config';
import { diagnosticsHandlers } from '@/modules/diagnostics';

router.register(
  shieldHandlers,
  observationHandlers,
  syncHandlers,
  configHandlers,
  diagnosticsHandlers
);
router.listen();
```

**Inter-module calls go through the router** — e.g., `observations/upload.ts` sends `ENQUEUE_UPLOAD` rather than importing from `modules/sync/`. This is the single chokepoint for tracing/logging cross-feature flow.

**Exception**: each entry-point file (`service-worker.ts`, `x-feed.ts`, `popup.ts`) is a composition root and may import from any module.

### 5.5 Data Flow — Observation Collection (canonical example)

```
DOM mutation
  → platform/twitter/twitter.adapter detects post node
  → modules/observations/collector reads node + calls twitter.api-parser
  → hasher applies HMAC (key fetched via GET_CONFIG message)
  → dp-noise applies Laplace noise to engagement counts
  → observation.repo upserts into SQLite (via storage/sqlite/driver)
  → upload sends ENQUEUE_UPLOAD message
  → modules/sync/upload-queue persists job in upload-queue.kv
  → ws-client drains queue and sends to backend
```

### 5.6 Storage — SQLite Schema & Migrations

```
storage/sqlite/
├── driver.ts                # opens OPFS DB; exposes exec/run/all/get; single connection
├── schema/                  # SOURCE OF TRUTH for current shape (docs + tests only; NOT executed at runtime)
│   ├── accounts.sql
│   ├── observations.sql
│   └── debug_identity_map.sql
├── migrations/              # append-only, ordered, executed at runtime in filename order
│   ├── 0001_baseline.sql    # full current schema as fresh CREATE TABLE
│   └── README.md            # policy: how to add a migration, naming rules
└── migration-runner.ts
```

**Migration-runner contract:**

1. On service-worker startup, runner ensures `_schema_migrations` table exists (columns: `filename TEXT PRIMARY KEY`, `applied_at INTEGER`).
2. Loads all `migrations/*.sql` files at build time via `import.meta.glob('./migrations/*.sql', { as: 'raw', eager: true })`.
3. Diffs against `_schema_migrations` rows; runs new files in filename-sort order, each inside its own transaction.
4. Migration files are pure SQL. Data backfills are out of scope for this refactor (pre-launch). If a future migration ever needs imperative logic, it will be introduced then as a separate mechanism — this baseline runner has no `.ts` migration hook.
5. **Drift test** (`storage/sqlite/__tests__/schema-drift.test.ts`) runs all migrations on a fresh in-memory DB and asserts the resulting `sqlite_schema` table matches the declarations in `schema/*.sql`. If they diverge, either a migration is missing or `schema/` is stale.

**Why split `schema/` and `migrations/`:**

- `schema/` answers "what does the DB look like right now?" without reading 50 migration files.
- `migrations/` is the append-only history. Repos depend on `migrations/` (via runner); the drift test keeps `schema/` honest.

### 5.7 Storage — `chrome.storage` KV Layer

`storage/kv/`:

```ts
// kv.contract.ts
export interface KVStore<T> {
  get(): Promise<T | null>;
  set(value: T): Promise<void>;
  remove(): Promise<void>;
  onChange(cb: (next: T | null, prev: T | null) => void): () => void;
}

// namespaces/auth-keys.kv.ts
import { z } from 'zod';
import { localKv } from '../local-area';

const AuthKeysSchema = z.object({ hmacKey: z.string(), jwt: z.string().optional() });
export type AuthKeys = z.infer<typeof AuthKeysSchema>;
export const authKeysStore = localKv<AuthKeys>('config:auth-keys', AuthKeysSchema);
```

- One file per namespace under `namespaces/`. Each declares its key, area (local/session), and Zod schema for read-time validation.
- All 48 existing raw call sites are migrated to typed namespace stores.
- ESLint rule (`no-restricted-syntax` on `chrome.storage.local.get/set` outside `storage/kv/`) blocks new raw calls.

### 5.8 Platform Layer

`platform/` is orthogonal to `modules/`. It centralizes platform-specific concerns (DOM selectors, XHR parsing, adapter implementation) behind a single contract.

```ts
// platform.contract.ts
export interface PlatformAdapter {
  readonly name: string; // "twitter" | "reddit" | ...
  matches(hostname: string): boolean;
  extractPost(node: Element): RawPost | null;
  // ...
}

// platform.registry.ts
export const platformRegistry = {
  resolve(hostname: string): PlatformAdapter | null {
    /* ... */
  },
};
```

Only `twitter/` is implemented in this refactor. `adapter.registry.ts` (currently in `content-scripts/adapters/`) consolidates into `platform.registry.ts`.

## 6. Naming Conventions

| Kind                                     | Convention                                                                                                                                                                                                              | Example                                                                           |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Folders                                  | kebab-case, singular for modules                                                                                                                                                                                        | `modules/shield/`, `platform/twitter/`                                            |
| Files                                    | kebab-case, descriptive noun(-suffix)                                                                                                                                                                                   | `score-cache.ts`, `ws-client.ts`                                                  |
| File suffixes (applied where meaningful) | `.repo.ts` (SQLite repo), `.kv.ts` (chrome.storage namespace), `.adapter.ts` (platform adapter), `.contract.ts` (interface only), `.sql` (schema/migration)                                                             | `observation.repo.ts`, `auth-keys.kv.ts`, `twitter.adapter.ts`, `kv.contract.ts`  |
| Reserved file-suffixes (NOT to use)      | `.service.ts`, `.util.ts` (use `shared/util/<specific>.ts`), `.manager.ts` as a generic suffix (e.g., `foo.manager.ts` is banned; `key-manager.ts` as a single kebab name is allowed when "manage" is the literal role) | —                                                                                 |
| Types files                              | `types.ts` for module-local; `shared/types/<concept>.ts` for shared                                                                                                                                                     | `modules/shield/types.ts`, `shared/types/platform.ts`                             |
| Classes                                  | PascalCase. Avoid `Service` suffix entirely. Avoid `Manager` suffix unless the class genuinely manages a lifecycle (open/close, register/deregister, rotate).                                                           | `ScoreCache`, `WsClient`, `KeyManager` (allowed — manages key rotation lifecycle) |
| Functions                                | camelCase, verb-first                                                                                                                                                                                                   | `collectObservation()`, `applyDpNoise()`                                          |
| Constants                                | SCREAMING_SNAKE for module-level immutable                                                                                                                                                                              | `SHIELD_CACHE_TTL_MS`                                                             |
| Message types                            | SCREAMING_SNAKE, verb-noun                                                                                                                                                                                              | `GET_SHIELD_DECISION`, `ENQUEUE_UPLOAD`                                           |
| `chrome.storage` keys                    | `<module>:<concept>` namespaced                                                                                                                                                                                         | `shield:cache`, `config:auth-keys`, `sync:upload-queue`                           |
| SQL tables                               | snake_case, plural                                                                                                                                                                                                      | `observations`, `accounts`                                                        |
| SQL columns                              | snake_case                                                                                                                                                                                                              | `author_id_hash`, `first_seen_at`                                                 |
| Migration files                          | `NNNN_snake_case_description.sql`                                                                                                                                                                                       | `0001_baseline.sql`, `0002_add_cascade_columns.sql`                               |
| Test files                               | mirror source path under `__tests__/`, suffixed `.test.ts`                                                                                                                                                              | `modules/shield/__tests__/score-cache.test.ts`                                    |
| Entry-point files                        | platform/context name only                                                                                                                                                                                              | `entry/content-scripts/x-feed.ts`, `entry/service-worker.ts`                      |

**ESLint enforcement (`eslint.config.ts`):**

- `unicorn/filename-case`: kebab-case.
- `eslint-plugin-boundaries`: import rules from §5.2.
- `no-restricted-syntax`: blocks raw `chrome.storage.*.get/set` outside `storage/kv/`.
- `no-restricted-syntax`: blocks `.service.ts` and generic `.util.ts` filenames.
- `import/order`: enforced grouping.

## 7. Hot-File Decomposition

| File                                                               | LOC today | Splits into                                                                                                                                       |
| ------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `background/message-router.ts`                                     | 590       | `messaging/router.ts` (~50) + `messaging/handler-registry.ts` (~40) + each module's `handlers.ts`                                                 |
| `content-scripts/shield-overlay.ts`                                | 632       | `modules/shield/feed-observer.ts` + `modules/shield/overlay-renderer.ts` + `modules/shield/score-cache.ts`                                        |
| `background/shield-ws.ts`                                          | 422       | `modules/sync/ws-client.ts` (transport) + `modules/shield/score-sync.ts` (shield decode/dispatch) + key-cleanup → `modules/config/key-manager.ts` |
| `background/config.manager.ts`                                     | 279       | `modules/config/key-manager.ts` + `auth.ts` + `tier.ts` + `runtime-flags.ts`                                                                      |
| `background/dp-noise.ts` + `shared/crypto/dp-noise.ts` (duplicate) | —         | `shared/crypto/dp-noise.ts` (primitive) + `modules/observations/dp-noise.ts` (applies to `RawObservation`)                                        |

**Dead code removed:**

- `src/workers/pipeline.worker.ts` — declared in `vite.config.ts` rollupOptions but never instantiated. Delete file and Vite reference.
- `src/content-scripts/adapters/adapter.registry.ts` — consolidates into `platform/platform.registry.ts`.

## 8. Error Handling

- Module handlers return `Result<T, E>` discriminated unions from `shared/util/result.ts`. The router translates to thrown errors only at the `chrome.runtime` boundary.
- "Extension context invalidated" is caught in **one** place (`messaging/router.ts`) and surfaced as a typed error code; no silent `catch {}` scattered through call sites.
- KV reads validate via Zod; on schema mismatch, log a structured event to `diagnostics/audit-log` and return `null` (do not crash service worker).
- SQLite errors propagate through repo methods as typed errors; the migration runner halts on failure and logs the offending filename.

## 9. Testing

- Unit tests live under each module's `__tests__/`, mirroring source path.
- `storage/sqlite/__tests__/migration-runner.test.ts` runs all migrations from scratch on a fresh in-memory DB.
- `storage/sqlite/__tests__/schema-drift.test.ts` compares post-migration `sqlite_schema` to declarations in `schema/*.sql`.
- `messaging/__tests__/router.test.ts` verifies handler registration, dispatch, and error mapping.
- `storage/kv/__tests__/*.test.ts` verifies each namespace round-trips and rejects schema-invalid values.
- Existing Vitest setup preserved; no test framework change.
- All hot-file decompositions must ship with new unit tests for each extracted unit (no untested code is moved).

## 10. Execution Plan (high-level — detailed plan via writing-plans)

Phases are sequential. Each ends with green tests + working dev build.

1. **Scaffold** — create empty new directory tree alongside old code; add `eslint.config.ts` initially in warn-only mode.
2. **Storage foundation** — build `storage/sqlite/driver.ts`, write `0001_baseline.sql` from current schema, build `migration-runner.ts`, add drift test. Swap callers from old `LocalSQLiteStore` to new driver.
3. **KV namespaces** — create typed stores for all 48 existing call sites, grouped one PR per module's worth.
4. **Messaging foundation** — `router.ts` + `handler-registry.ts`; dual-run with old router behind a feature flag until all modules have migrated.
5. **Module migration** — one module per PR, in dependency order: `config` → `sync` → `observations` → `shield` → `diagnostics`. Each PR moves files, splits hot-spots, registers handlers via the new router, deletes superseded old code.
6. **Entry points** — rewrite `service-worker.ts`, `x-feed.ts`, `popup.ts` against module public APIs.
7. **Platform consolidation** — move `content-scripts/adapters/*` into `platform/`; delete `adapter.registry.ts`.
8. **Cleanup** — delete `pipeline.worker.ts`, duplicate `dp-noise.ts`; retire dual-run flag; flip ESLint to error.
9. **Docs** — write `extension/README.md` and `extension/ARCHITECTURE.md` covering module map, data flow diagram, naming conventions, migration policy.

Because data preservation is not required, step 2's baseline migration is a fresh `CREATE TABLE`; no backfill is needed.

## 11. Open Questions / Risks

- **`pipeline.worker.ts` deletion**: confirmed unused via grep, but a final check before deletion is in the implementation plan.
- **`adapter.registry.ts` ownership**: currently in `content-scripts/adapters/`, with one consumer; consolidation into `platform/` is mechanical but worth verifying no entry-point references it.
- **Vite import.meta.glob with `as: 'raw'`** has been stable since Vite 4; migration runner depends on it. Falls back to explicit imports if needed.
- **wa-sqlite OPFS connection lifecycle** in MV3 service workers: existing code uses one connection per service-worker boot; refactor preserves this.
