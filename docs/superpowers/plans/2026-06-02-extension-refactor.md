# Dissipate Browser Extension — Structural Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor `/extension/src/` into feature-vertical modules with extracted SQL schema, versioned migrations, typed `chrome.storage` namespaces, a thin handler-registry message router, and decomposed hot-spot files — applying consistent naming conventions enforced by ESLint.

**Architecture:** Feature-vertical modules (`modules/{observations,shield,sync,config,diagnostics}/`) with a public `index.ts`; cross-cutting `storage/sqlite/` (driver + schema + migrations + runner) and `storage/kv/` (typed namespaces); orthogonal `platform/` axis (twitter only for now); thin `messaging/router.ts` with module-owned handler registration; entry-points (`entry/`) as composition roots. Inter-module communication goes through messages, not imports. ESLint enforces all boundaries and naming.

**Tech Stack:** TypeScript 5.5 (strict), Vite 5.4 + `@crxjs/vite-plugin`, `wa-sqlite` over OPFS, Zod 3.23, Vitest 2.1 + `@vitest/browser` + `fake-indexeddb`, ESLint 9 (flat config) + `eslint-plugin-boundaries` + `eslint-plugin-unicorn`.

**Spec:** `docs/superpowers/specs/2026-06-02-extension-refactor-design.md`

**Branch:** `refactor/extension-structure-and-naming` (worktree at `.claude/worktrees/refactor+extension-structure-and-naming/`)

**Commit policy:** Conventional commits; one commit per task unless the task says otherwise; no AI/co-author trailers.

---

## Pre-flight

All paths below are relative to the repo root (`/Users/bob.jansen/projects/dissipate/`).

Run commands from the worktree:
`cd .claude/worktrees/refactor+extension-structure-and-naming/extension`

Tests must remain green after every task: `pnpm -C extension test`.

---

## Phase 1 — Scaffold & Tooling

### Task 1.1: Create empty target directory tree

**Files:**

- Create: `extension/src/entry/.gitkeep`
- Create: `extension/src/modules/observations/.gitkeep`
- Create: `extension/src/modules/shield/.gitkeep`
- Create: `extension/src/modules/sync/.gitkeep`
- Create: `extension/src/modules/config/.gitkeep`
- Create: `extension/src/modules/diagnostics/.gitkeep`
- Create: `extension/src/platform/twitter/.gitkeep`
- Create: `extension/src/storage/sqlite/schema/.gitkeep`
- Create: `extension/src/storage/sqlite/migrations/.gitkeep`
- Create: `extension/src/storage/kv/namespaces/.gitkeep`
- Create: `extension/src/messaging/.gitkeep`

- [ ] **Step 1:** Create the directories with `.gitkeep` files so git tracks them empty.
- [ ] **Step 2:** Verify tree exists: `find extension/src -type d | sort`
- [ ] **Step 3:** Commit: `git add extension/src && git commit -m "chore(extension): scaffold target directory tree"`

### Task 1.2: Add ESLint flat config (warn-only initially)

**Files:**

- Create: `extension/eslint.config.ts`
- Modify: `extension/package.json` (add devDeps + lint script)

- [ ] **Step 1:** Add devDependencies (exact versions per global standards):
  ```bash
  pnpm -C extension add -DE eslint@9.17.0 typescript-eslint@8.18.2 eslint-plugin-boundaries@5.0.1 eslint-plugin-unicorn@56.0.1 eslint-plugin-import@2.31.0 jiti@2.4.2
  ```
- [ ] **Step 2:** Add `"lint": "eslint src --max-warnings=0"` and `"lint:warn": "eslint src"` to `extension/package.json` scripts.
- [ ] **Step 3:** Write `extension/eslint.config.ts`:

  ```ts
  import tseslint from 'typescript-eslint';
  import boundaries from 'eslint-plugin-boundaries';
  import unicorn from 'eslint-plugin-unicorn';
  import importPlugin from 'eslint-plugin-import';

  export default tseslint.config(
    {
      ignores: ['dist/', 'node_modules/', '**/*.d.ts'],
    },
    ...tseslint.configs.recommended,
    {
      plugins: { boundaries, unicorn, import: importPlugin },
      settings: {
        'boundaries/elements': [
          { type: 'shared', pattern: 'src/shared/**' },
          { type: 'messaging-contract', pattern: 'src/messaging/envelope.ts' },
          { type: 'messaging', pattern: 'src/messaging/**' },
          { type: 'storage', pattern: 'src/storage/**' },
          { type: 'platform', pattern: 'src/platform/**' },
          { type: 'module', pattern: 'src/modules/*/**', capture: ['name'] },
          { type: 'entry', pattern: 'src/entry/**' },
        ],
      },
      rules: {
        'unicorn/filename-case': ['warn', { case: 'kebabCase' }],
        'boundaries/element-types': [
          'warn',
          {
            default: 'disallow',
            rules: [
              { from: 'shared', allow: ['shared'] },
              { from: 'messaging-contract', allow: ['shared'] },
              { from: 'messaging', allow: ['shared', 'messaging-contract'] },
              { from: 'storage', allow: ['shared'] },
              { from: 'platform', allow: ['shared'] },
              {
                from: 'module',
                allow: [
                  'shared',
                  'storage',
                  'platform',
                  'messaging',
                  'messaging-contract',
                  ['module', { name: '${from.name}' }],
                ],
              },
              {
                from: 'entry',
                allow: [
                  'shared',
                  'storage',
                  'platform',
                  'messaging',
                  'messaging-contract',
                  'module',
                ],
              },
            ],
          },
        ],
        'no-restricted-syntax': [
          'warn',
          {
            selector: 'Literal[value=/\\.service\\.ts$/]',
            message: 'Avoid .service.ts suffix; name files by role (e.g., score-cache.ts).',
          },
        ],
        'import/order': ['warn', { 'newlines-between': 'always', alphabetize: { order: 'asc' } }],
      },
    }
  );
  ```

- [ ] **Step 4:** Run `pnpm -C extension lint:warn` and verify it executes (warnings are fine; existing code predates the rules).
- [ ] **Step 5:** Commit: `git add extension/eslint.config.ts extension/package.json extension/pnpm-lock.yaml && git commit -m "chore(extension): add eslint flat config with boundary + naming rules (warn)"`

### Task 1.3: Add `chrome.storage` raw-call ban (warn-only, scoped)

**Files:**

- Modify: `extension/eslint.config.ts`

- [ ] **Step 1:** Add an override block that warns on raw `chrome.storage.*.get/set/remove` outside `src/storage/kv/`:
  ```ts
  {
    files: ['src/**/*.ts'],
    ignores: ['src/storage/kv/**'],
    rules: {
      'no-restricted-syntax': ['warn', {
        selector: "MemberExpression[object.object.object.name='chrome'][object.object.property.name='storage']",
        message: 'Use a typed KV namespace from src/storage/kv/namespaces/ instead of raw chrome.storage.',
      }],
    },
  }
  ```
- [ ] **Step 2:** Run `pnpm -C extension lint:warn` — expect warnings for the 48 existing raw calls.
- [ ] **Step 3:** Commit: `git add extension/eslint.config.ts && git commit -m "chore(extension): warn on raw chrome.storage outside storage/kv"`

---

## Phase 2 — Storage Foundation (SQLite)

### Task 2.1: Extract current schema into `schema/*.sql` files (source of truth)

**Files:**

- Create: `extension/src/storage/sqlite/schema/accounts.sql`
- Create: `extension/src/storage/sqlite/schema/observations.sql`
- Create: `extension/src/storage/sqlite/schema/debug_identity_map.sql`

- [ ] **Step 1:** Write `extension/src/storage/sqlite/schema/accounts.sql`:
  ```sql
  CREATE TABLE accounts (
    author_id_hash     TEXT PRIMARY KEY,
    platform           TEXT NOT NULL,
    first_seen_at      TEXT NOT NULL,
    last_seen_at       TEXT NOT NULL,
    obs_count          INTEGER NOT NULL DEFAULT 0,
    followers          INTEGER,
    following          INTEGER,
    location           TEXT,
    automation_score   REAL,
    coordination_score REAL
  ) STRICT;
  ```
- [ ] **Step 2:** Write `extension/src/storage/sqlite/schema/observations.sql` (copy column list from `extension/src/workers/storage/local-sqlite.store.ts:25-72`, then append the three indexes from lines 64-71). Use a single CREATE TABLE plus three CREATE INDEX statements.
- [ ] **Step 3:** Write `extension/src/storage/sqlite/schema/debug_identity_map.sql` (copy lines 76-82 from `local-sqlite.store.ts`).
- [ ] **Step 4:** Commit: `git add extension/src/storage/sqlite/schema/ && git commit -m "feat(extension/storage): extract current SQLite schema into .sql source-of-truth files"`

### Task 2.2: Write `0001_baseline.sql` migration

**Files:**

- Create: `extension/src/storage/sqlite/migrations/0001_baseline.sql`
- Create: `extension/src/storage/sqlite/migrations/README.md`

- [ ] **Step 1:** Write `0001_baseline.sql` as a single transactional file containing the SQL from all three `schema/*.sql` files concatenated in order (accounts → observations → debug_identity_map), plus the `PRAGMA journal_mode=WAL;` and `PRAGMA foreign_keys=ON;` directives at the top. Do not include CREATE TABLE IF NOT EXISTS — use plain CREATE TABLE because each migration runs once.
- [ ] **Step 2:** Write `migrations/README.md`:

  ```markdown
  # SQLite Migrations

  Filename format: `NNNN_snake_case_description.sql` where NNNN is a 4-digit
  zero-padded sequence. Files are applied in filename-sort order, once each,
  tracked in the `_schema_migrations` table.

  Rules:

  - Never edit a migration after it has shipped — add a new one.
  - One transaction's worth of SQL per file. The runner wraps each file in a
    BEGIN/COMMIT.
  - Pure SQL only. No imperative logic. This baseline runner has no `.ts`
    migration hook.
  - When adding a migration, update the corresponding `schema/*.sql` file so
    the source-of-truth declaration matches the new shape. The drift test
    will catch you if you forget.
  ```

- [ ] **Step 3:** Commit: `git add extension/src/storage/sqlite/migrations/ && git commit -m "feat(extension/storage): add 0001 baseline migration and migrations README"`

### Task 2.3: Implement SQLite driver

**Files:**

- Create: `extension/src/storage/sqlite/driver.ts`

- [ ] **Step 1:** Write `driver.ts` extracting the connection-opening + OPFS-VFS logic from `extension/src/workers/storage/local-sqlite.store.ts:88-203`. Public API:
  ```ts
  export interface SqliteDriver {
    exec(sql: string): Promise<void>;
    run(sql: string, params?: unknown[]): Promise<void>;
    query<T extends object>(sql: string, params?: unknown[]): Promise<T[]>;
    close(): Promise<void>;
  }
  export async function openSqlite(): Promise<SqliteDriver>;
  export async function openInMemorySqlite(): Promise<SqliteDriver>; // explicit fallback for tests
  ```
  Internal: keep the wa-sqlite handle behind the interface. The OPFS-or-memory selection moves from `initialize()` (line 107-122) into `openSqlite()`. `openInMemorySqlite()` always uses the default in-memory VFS.
- [ ] **Step 2:** Commit: `git add extension/src/storage/sqlite/driver.ts && git commit -m "feat(extension/storage): add sqlite driver with OPFS + in-memory factories"`

### Task 2.4: Implement migration runner — failing test first

**Files:**

- Create: `extension/tests/storage/migration-runner.test.ts`

- [ ] **Step 1:** Write a failing test:

  ```ts
  import { describe, it, expect } from 'vitest';
  import { openInMemorySqlite } from '../../src/storage/sqlite/driver';
  import { runMigrations, listAppliedMigrations } from '../../src/storage/sqlite/migration-runner';

  describe('migration-runner', () => {
    it('applies 0001_baseline on a fresh db and records it', async () => {
      const db = await openInMemorySqlite();
      await runMigrations(db);
      const applied = await listAppliedMigrations(db);
      expect(applied).toEqual(['0001_baseline.sql']);
      const tables = await db.query<{ name: string }>(
        "SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name"
      );
      expect(tables.map((t) => t.name)).toEqual(
        expect.arrayContaining([
          '_schema_migrations',
          'accounts',
          'observations',
          'debug_identity_map',
        ])
      );
    });

    it('is idempotent — running twice applies each migration once', async () => {
      const db = await openInMemorySqlite();
      await runMigrations(db);
      await runMigrations(db); // must not throw
      const applied = await listAppliedMigrations(db);
      expect(applied).toEqual(['0001_baseline.sql']);
    });
  });
  ```

- [ ] **Step 2:** Run the test, expect failure (module not found):
  ```
  pnpm -C extension test tests/storage/migration-runner.test.ts
  ```
- [ ] **Step 3:** Commit: `git add extension/tests/storage/migration-runner.test.ts && git commit -m "test(extension/storage): add failing migration-runner tests"`

### Task 2.5: Implement migration runner

**Files:**

- Create: `extension/src/storage/sqlite/migration-runner.ts`

- [ ] **Step 1:** Write `migration-runner.ts`:

  ```ts
  import type { SqliteDriver } from './driver';

  const migrations = import.meta.glob('./migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;

  async function ensureMigrationsTable(db: SqliteDriver): Promise<void> {
    await db.exec(`
      CREATE TABLE IF NOT EXISTS _schema_migrations (
        filename   TEXT PRIMARY KEY,
        applied_at INTEGER NOT NULL
      ) STRICT;
    `);
  }

  export async function listAppliedMigrations(db: SqliteDriver): Promise<string[]> {
    await ensureMigrationsTable(db);
    const rows = await db.query<{ filename: string }>(
      'SELECT filename FROM _schema_migrations ORDER BY filename'
    );
    return rows.map((r) => r.filename);
  }

  export async function runMigrations(db: SqliteDriver): Promise<void> {
    await ensureMigrationsTable(db);
    const applied = new Set(await listAppliedMigrations(db));
    const files = Object.keys(migrations)
      .map((path) => ({ path, filename: path.replace(/^.*\//, '') }))
      .sort((a, b) => a.filename.localeCompare(b.filename));

    for (const { path, filename } of files) {
      if (applied.has(filename)) continue;
      const sql = migrations[path]!;
      await db.exec('BEGIN');
      try {
        await db.exec(sql);
        await db.run('INSERT INTO _schema_migrations (filename, applied_at) VALUES (?, ?)', [
          filename,
          Date.now(),
        ]);
        await db.exec('COMMIT');
      } catch (err) {
        await db.exec('ROLLBACK');
        throw new Error(`Migration ${filename} failed: ${(err as Error).message}`);
      }
    }
  }
  ```

- [ ] **Step 2:** Run the tests, expect pass:
  ```
  pnpm -C extension test tests/storage/migration-runner.test.ts
  ```
- [ ] **Step 3:** If the in-memory build of wa-sqlite cannot import `?raw` files in the vitest environment, add to `extension/vitest.config.ts`:
  ```ts
  // inside test.alias or assetsInclude
  assetsInclude: ['**/*.sql'];
  ```
  and re-run. If still failing, expose a `runMigrationsWithFiles(db, files)` overload for tests.
- [ ] **Step 4:** Commit: `git add extension/src/storage/sqlite/migration-runner.ts extension/vitest.config.ts && git commit -m "feat(extension/storage): implement migration-runner with idempotent SQL application"`

### Task 2.6: Schema drift test

**Files:**

- Create: `extension/tests/storage/schema-drift.test.ts`

- [ ] **Step 1:** Write the test:

  ```ts
  import { describe, it, expect } from 'vitest';
  import { openInMemorySqlite } from '../../src/storage/sqlite/driver';
  import { runMigrations } from '../../src/storage/sqlite/migration-runner';

  const schemas = import.meta.glob('../../src/storage/sqlite/schema/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;

  function normalize(sql: string): string {
    return sql
      .replace(/\s+/g, ' ')
      .replace(/\s*([(),;])\s*/g, '$1')
      .trim()
      .toLowerCase();
  }

  describe('schema-drift', () => {
    it('migrations produce the same tables as schema/*.sql declares', async () => {
      const db = await openInMemorySqlite();
      await runMigrations(db);
      const rows = await db.query<{ name: string; sql: string }>(
        "SELECT name, sql FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != '_schema_migrations' ORDER BY name"
      );
      const declared = Object.entries(schemas)
        .map(([path, sql]) => {
          const name = path.replace(/^.*\//, '').replace(/\.sql$/, '');
          return { name, sql: normalize(sql) };
        })
        .sort((a, b) => a.name.localeCompare(b.name));

      const actual = rows
        .map((r) => ({ name: r.name, sql: normalize(r.sql) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      expect(actual.map((a) => a.name)).toEqual(declared.map((d) => d.name));
      // Soft compare body: each declared CREATE TABLE should appear in actual
      for (const d of declared) {
        const a = actual.find((x) => x.name === d.name)!;
        expect(a.sql).toContain(d.sql.replace(/^create table /, 'create table ').split(')')[0]!);
      }
    });
  });
  ```

- [ ] **Step 2:** Run: `pnpm -C extension test tests/storage/schema-drift.test.ts`. Expect pass.
- [ ] **Step 3:** Commit: `git add extension/tests/storage/schema-drift.test.ts && git commit -m "test(extension/storage): add schema drift guard"`

### Task 2.7: Swap repositories onto the new driver

**Files:**

- Modify: `extension/src/repositories/local-observation.repo.ts`
- Modify: `extension/src/repositories/local-account.repo.ts`
- Modify: `extension/src/background/store.ts` (or wherever `LocalSQLiteStore` is instantiated)
- Modify: `extension/src/background/service-worker.ts`

- [ ] **Step 1:** Change the repos' constructor types from `LocalSQLiteStore` to `SqliteDriver` (interface compatible — `query`, `run`, `exec` all exist with same signatures).
- [ ] **Step 2:** Replace the instantiation site (search for `LocalSQLiteStore.open()` / `new LocalSQLiteStore()`):
  ```ts
  import { openSqlite } from '@/storage/sqlite/driver';
  import { runMigrations } from '@/storage/sqlite/migration-runner';
  const db = await openSqlite();
  await runMigrations(db);
  ```
- [ ] **Step 3:** Run all existing repo tests: `pnpm -C extension test tests/repositories.test.ts tests/local-sqlite.test.ts`. Expect pass.
- [ ] **Step 4:** Delete `extension/src/workers/storage/local-sqlite.store.ts`. Update any imports (likely `extension/tests/local-sqlite.test.ts` and the repos). The old test file should be rewritten to test the new driver — rename it to `extension/tests/storage/driver.test.ts` and adapt assertions.
- [ ] **Step 5:** Run full test suite: `pnpm -C extension test`. Expect pass.
- [ ] **Step 6:** Commit: `git add -A && git commit -m "refactor(extension/storage): repos consume SqliteDriver interface; drop LocalSQLiteStore"`

---

## Phase 3 — Storage Foundation (typed KV namespaces)

### Task 3.1: KV contract + area implementations

**Files:**

- Create: `extension/src/storage/kv/kv.contract.ts`
- Create: `extension/src/storage/kv/local-area.ts`
- Create: `extension/src/storage/kv/session-area.ts`
- Create: `extension/tests/storage/kv-area.test.ts`

- [ ] **Step 1:** Write `kv.contract.ts`:

  ```ts
  import type { z } from 'zod';

  export interface KVStore<T> {
    readonly key: string;
    get(): Promise<T | null>;
    set(value: T): Promise<void>;
    remove(): Promise<void>;
    onChange(cb: (next: T | null, prev: T | null) => void): () => void;
  }

  export type KVArea = 'local' | 'session';

  export interface KVFactory {
    <T>(key: string, schema: z.ZodType<T>): KVStore<T>;
  }
  ```

- [ ] **Step 2:** Write `local-area.ts`:

  ```ts
  import type { z } from 'zod';
  import type { KVStore } from './kv.contract';

  export const localKv = <T>(key: string, schema: z.ZodType<T>): KVStore<T> => ({
    key,
    async get() {
      const raw = await chrome.storage.local.get(key);
      const value = raw[key];
      if (value === undefined) return null;
      const parsed = schema.safeParse(value);
      return parsed.success ? parsed.data : null;
    },
    async set(value) {
      schema.parse(value);
      await chrome.storage.local.set({ [key]: value });
    },
    async remove() {
      await chrome.storage.local.remove(key);
    },
    onChange(cb) {
      const listener = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string
      ) => {
        if (areaName !== 'local' || !(key in changes)) return;
        const { newValue, oldValue } = changes[key]!;
        const next = newValue === undefined ? null : (schema.safeParse(newValue).data ?? null);
        const prev = oldValue === undefined ? null : (schema.safeParse(oldValue).data ?? null);
        cb(next, prev);
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    },
  });
  ```

- [ ] **Step 3:** Write `session-area.ts` analogously, replacing `chrome.storage.local` with `chrome.storage.session`.
- [ ] **Step 4:** Write `extension/tests/storage/kv-area.test.ts` covering get/set/remove/onChange and Zod rejection-returns-null.
- [ ] **Step 5:** Run tests: `pnpm -C extension test tests/storage/kv-area.test.ts`. Expect pass.
- [ ] **Step 6:** Commit: `git add -A && git commit -m "feat(extension/storage): add KV contract + local/session typed wrappers"`

### Task 3.2: Enumerate every existing `chrome.storage` key

**Files:**

- Create: `extension/docs/kv-inventory.md` (temporary — deleted in Phase 8)

- [ ] **Step 1:** Run:
  ```bash
  cd extension
  grep -rn "chrome\.storage\.\(local\|session\)\." src/ > /tmp/kv-call-sites.txt
  ```
- [ ] **Step 2:** Build a Markdown table in `extension/docs/kv-inventory.md` with columns: existing key, area (local/session), inferred type, current readers, current writers, target namespace (one of `auth-keys`, `shield-cache`, `upload-queue`, `tier-state`, `handle-resolver`, `notifications`, `audit`, `runtime-flags`). Run subagent if needed to read each call site.
- [ ] **Step 3:** Commit: `git add extension/docs/kv-inventory.md && git commit -m "docs(extension/storage): enumerate chrome.storage call sites for kv migration"`

### Task 3.3: Create one KV namespace per target

For each target namespace identified in Task 3.2, create a file under `extension/src/storage/kv/namespaces/<name>.kv.ts` following the template:

```ts
import { z } from 'zod';
import { localKv } from '../local-area';

const Schema = z.object({
  /* derived from current usage */
});
export type AuthKeys = z.infer<typeof Schema>;

export const authKeysStore = localKv<AuthKeys>('config:auth-keys', Schema);
```

**Concrete file list** (each one task; iterate through them):

- `extension/src/storage/kv/namespaces/auth-keys.kv.ts` (HMAC key + JWT — from `background/config.manager.ts` lines using `chrome.storage.local.get('hmacKey'/'jwt')`)
- `extension/src/storage/kv/namespaces/tier-state.kv.ts` (current tier + last-changed timestamp)
- `extension/src/storage/kv/namespaces/runtime-flags.kv.ts` (debug toggles)
- `extension/src/storage/kv/namespaces/handle-mappings.kv.ts` (from `background/handle-resolver.ts`)
- `extension/src/storage/kv/namespaces/shield-cache.kv.ts` (from `background/shield-cache.ts`)
- `extension/src/storage/kv/namespaces/upload-queue.kv.ts` (from `background/observation-handler.ts` queue logic)
- `extension/src/storage/kv/namespaces/notifications.kv.ts` (from `background/shield-ws.ts` notification state)
- `extension/src/storage/kv/namespaces/audit.kv.ts` (from `background/shield-audit.ts`)
- `extension/src/storage/kv/namespaces/sync-timestamps.kv.ts` (any `last_sync_at`-style keys)
- `extension/src/storage/kv/namespaces/action-urls.kv.ts` (from `background/shield-ws.ts` action-URL persistence)

For each:

- [ ] **Step 1:** Derive the Zod schema from current reads/writes (sample at least one read and one write site).
- [ ] **Step 2:** Write the namespace file using the template.
- [ ] **Step 3:** Write a quick round-trip test: `extension/tests/storage/namespaces/<name>.kv.test.ts` — `set`, `get` returns the value, `remove`, `get` returns `null`, invalid-shape returns `null`.
- [ ] **Step 4:** Run the namespace test.
- [ ] **Step 5:** Commit one namespace per commit: `git commit -m "feat(extension/storage): add <name> KV namespace"`

---

## Phase 4 — Messaging Foundation

### Task 4.1: Message envelope (moved/renamed)

**Files:**

- Create: `extension/src/messaging/envelope.ts`

- [ ] **Step 1:** Move the discriminated `MessageEnvelope` union from `extension/src/background/types.ts` into `extension/src/messaging/envelope.ts`. Re-export from the old path with a deprecation comment:
  ```ts
  // background/types.ts
  /** @deprecated import from '@/messaging/envelope' */
  export { MessageEnvelope } from '@/messaging/envelope';
  ```
- [ ] **Step 2:** Run `pnpm -C extension test`. Expect pass.
- [ ] **Step 3:** Commit: `git add -A && git commit -m "refactor(extension/messaging): move MessageEnvelope to messaging/envelope"`

### Task 4.2: Handler registry — failing test first

**Files:**

- Create: `extension/tests/messaging/handler-registry.test.ts`

- [ ] **Step 1:** Write the test:

  ```ts
  import { describe, it, expect, vi } from 'vitest';
  import { defineHandlers, mergeHandlers } from '../../src/messaging/handler-registry';

  describe('handler-registry', () => {
    it('defineHandlers preserves the keys', () => {
      const h = defineHandlers({ FOO: async () => ({ ok: true }) });
      expect(Object.keys(h)).toEqual(['FOO']);
    });

    it('mergeHandlers throws on duplicate keys', () => {
      const a = defineHandlers({ FOO: async () => ({ ok: true }) });
      const b = defineHandlers({ FOO: async () => ({ ok: true }) });
      expect(() => mergeHandlers(a, b)).toThrow(/duplicate handler.*FOO/i);
    });

    it('mergeHandlers combines distinct keys', () => {
      const a = defineHandlers({ FOO: async () => ({ ok: 1 }) });
      const b = defineHandlers({ BAR: async () => ({ ok: 2 }) });
      const merged = mergeHandlers(a, b);
      expect(Object.keys(merged).sort()).toEqual(['BAR', 'FOO']);
    });
  });
  ```

- [ ] **Step 2:** Run: `pnpm -C extension test tests/messaging/handler-registry.test.ts`. Expect fail.
- [ ] **Step 3:** Commit: `git add extension/tests/messaging/handler-registry.test.ts && git commit -m "test(extension/messaging): failing handler-registry tests"`

### Task 4.3: Implement handler registry

**Files:**

- Create: `extension/src/messaging/handler-registry.ts`

- [ ] **Step 1:** Write:

  ```ts
  import type { MessageEnvelope } from './envelope';

  export type Handler<M extends MessageEnvelope = MessageEnvelope, R = unknown> = (
    msg: M,
    ctx: { sender: chrome.runtime.MessageSender }
  ) => Promise<R>;

  export type HandlerMap = Record<string, Handler>;

  export function defineHandlers<H extends HandlerMap>(handlers: H): H {
    return handlers;
  }

  export function mergeHandlers(...maps: HandlerMap[]): HandlerMap {
    const out: HandlerMap = {};
    for (const map of maps) {
      for (const key of Object.keys(map)) {
        if (key in out) throw new Error(`duplicate handler: ${key}`);
        out[key] = map[key]!;
      }
    }
    return out;
  }
  ```

- [ ] **Step 2:** Run the test. Expect pass.
- [ ] **Step 3:** Commit: `git add -A && git commit -m "feat(extension/messaging): implement handler-registry"`

### Task 4.4: Implement router

**Files:**

- Create: `extension/src/messaging/router.ts`
- Create: `extension/tests/messaging/router.test.ts`

- [ ] **Step 1:** Write the failing test first (envelope dispatched to correct handler, missing handler returns typed error, handler error surfaces as typed error):

  ```ts
  import { describe, it, expect } from 'vitest';
  import { createRouter } from '../../src/messaging/router';
  import { defineHandlers } from '../../src/messaging/handler-registry';

  describe('router', () => {
    it('dispatches to the registered handler', async () => {
      const router = createRouter();
      router.register(defineHandlers({ PING: async () => ({ pong: true }) }));
      const result = await router.handle({ type: 'PING' } as any, {} as any);
      expect(result).toEqual({ ok: true, value: { pong: true } });
    });
    it('returns typed error on unknown message type', async () => {
      const router = createRouter();
      const result = await router.handle({ type: 'NOPE' } as any, {} as any);
      expect(result).toEqual({
        ok: false,
        error: { code: 'UNKNOWN_MESSAGE', message: expect.stringContaining('NOPE') },
      });
    });
    it('catches handler errors and returns typed result', async () => {
      const router = createRouter();
      router.register(
        defineHandlers({
          BAD: async () => {
            throw new Error('boom');
          },
        })
      );
      const result = await router.handle({ type: 'BAD' } as any, {} as any);
      expect(result).toEqual({ ok: false, error: { code: 'HANDLER_ERROR', message: 'boom' } });
    });
  });
  ```

- [ ] **Step 2:** Implement `router.ts`:

  ```ts
  import type { MessageEnvelope } from './envelope';
  import { mergeHandlers, type HandlerMap } from './handler-registry';

  export type RouterResult<T = unknown> =
    | { ok: true; value: T }
    | { ok: false; error: { code: string; message: string } };

  export interface Router {
    register(...maps: HandlerMap[]): void;
    handle(
      msg: MessageEnvelope,
      ctx: { sender: chrome.runtime.MessageSender }
    ): Promise<RouterResult>;
    listen(): void;
  }

  export function createRouter(): Router {
    let merged: HandlerMap = {};
    const router: Router = {
      register(...maps) {
        merged = mergeHandlers(merged, ...maps);
      },
      async handle(msg, ctx) {
        const handler = merged[msg.type];
        if (!handler) {
          return {
            ok: false,
            error: { code: 'UNKNOWN_MESSAGE', message: `no handler for ${msg.type}` },
          };
        }
        try {
          const value = await handler(msg, ctx);
          return { ok: true, value };
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return { ok: false, error: { code: 'HANDLER_ERROR', message } };
        }
      },
      listen() {
        chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
          router.handle(msg as MessageEnvelope, { sender }).then(sendResponse);
          return true; // keep channel open for async response
        });
      },
    };
    return router;
  }
  ```

- [ ] **Step 3:** Run tests, expect pass.
- [ ] **Step 4:** Commit: `git add -A && git commit -m "feat(extension/messaging): implement router with typed result envelope"`

---

## Phase 5 — Module Migration (one module per task group, in dependency order)

For each module migration, the same shape applies:

1. Create `modules/<name>/{index.ts, types.ts, handlers.ts}` plus the implementation files identified in the spec §5.3.
2. Move logic from the listed source files into the new homes, splitting hot-spots.
3. Replace direct `chrome.storage` calls with the typed namespace store created in Phase 3.
4. Re-wire callers to the module's public `index.ts`.
5. Delete the superseded files.
6. Add/move tests.
7. `pnpm -C extension test && pnpm -C extension build`.
8. Commit.

### Task 5.1: Migrate `config` module

**Source files consumed:** `background/config.manager.ts`, `shared/crypto/key-store.ts`.
**Target files created:**

- `modules/config/index.ts`
- `modules/config/types.ts`
- `modules/config/key-manager.ts`
- `modules/config/auth.ts`
- `modules/config/tier.ts`
- `modules/config/runtime-flags.ts`
- `modules/config/handlers.ts`

- [ ] **Step 1:** Read `background/config.manager.ts` in full. Identify the four concerns: HMAC key lifecycle, JWT auth, tier, debug flags. Note all public exports.
- [ ] **Step 2:** Create `modules/config/types.ts` with `Tier`, `AuthState`, `ConfigSnapshot` (consolidate types currently spread across `background/types.ts` and `config.manager.ts`).
- [ ] **Step 3:** Create `modules/config/key-manager.ts` with a `KeyManager` class. It depends on `authKeysStore` from `storage/kv/namespaces/auth-keys.kv.ts`. Methods: `getOrCreate()`, `rotate()`, `clear()`.
- [ ] **Step 4:** Create `modules/config/auth.ts` — JWT read/write/clear through `authKeysStore`.
- [ ] **Step 5:** Create `modules/config/tier.ts` — tier read/write through `tierStateStore`; expose `onTierChange()`.
- [ ] **Step 6:** Create `modules/config/runtime-flags.ts` — debug-mode toggles through `runtimeFlagsStore`.
- [ ] **Step 7:** Create `modules/config/handlers.ts` with `defineHandlers({...})` covering `GET_CONFIG`, `SET_TIER`, `ROTATE_KEYS`, `SET_DEBUG_MODE`, etc.
- [ ] **Step 8:** Create `modules/config/index.ts` re-exporting the public surface: `keyManager`, `auth`, `tier`, `runtimeFlags`, `configHandlers`, and the types from `types.ts`.
- [ ] **Step 9:** Replace all imports of `background/config.manager` with `@/modules/config`. Run `grep -rn "background/config.manager" extension/src` — should be empty after.
- [ ] **Step 10:** Delete `extension/src/background/config.manager.ts` and `extension/src/shared/crypto/key-store.ts` (move the HMAC-key generation primitive — if any — into `shared/crypto/hmac.ts` first if reused).
- [ ] **Step 11:** Move `extension/tests/config-manager.test.ts` to `extension/tests/modules/config.test.ts` and adapt to the new exports. Move `extension/tests/key-store.test.ts` to `extension/tests/modules/config-key-manager.test.ts`.
- [ ] **Step 12:** Run: `pnpm -C extension test && pnpm -C extension build`. Expect pass.
- [ ] **Step 13:** Commit: `git add -A && git commit -m "refactor(extension): migrate config into modules/config with split responsibilities"`

### Task 5.2: Migrate `sync` module

**Source files consumed:** `background/shield-ws.ts` (transport portion only), `background/observation-handler.ts` (queue + upload portion).
**Target files created:**

- `modules/sync/index.ts`
- `modules/sync/types.ts`
- `modules/sync/ws-client.ts`
- `modules/sync/upload-queue.ts`
- `modules/sync/api-client.ts`
- `modules/sync/handlers.ts`

- [ ] **Step 1:** Read `background/shield-ws.ts` in full. Mark the transport-only sections (WebSocket lifecycle, reconnect, heartbeat, send/recv plumbing) vs the shield-specific decode (which stays for Task 5.4 in `modules/shield/score-sync.ts`).
- [ ] **Step 2:** Create `modules/sync/ws-client.ts` with a `WsClient` class — connect, reconnect with backoff, heartbeat, `send()`, `onMessage(cb)`, `close()`.
- [ ] **Step 3:** Create `modules/sync/upload-queue.ts` backed by `uploadQueueStore` KV; methods: `enqueue(job)`, `drain(consumer)`, `size()`.
- [ ] **Step 4:** Create `modules/sync/api-client.ts` for REST uploads. Reads auth from the `config` module via `keyManager`/`auth` direct import (sync depends on config — that's allowed; the inter-module rule forbids `shield → observations` etc., not the natural composition root chain). **Update:** to respect strict no-cross-module rule, replace direct import with a message: `ENQUEUE_UPLOAD` and `GET_CONFIG` instead. Pick whichever the team prefers — the spec says messages, so use messages here.
- [ ] **Step 5:** Create `modules/sync/handlers.ts` with `ENQUEUE_UPLOAD`, `FORCE_FLUSH`, `GET_SYNC_STATUS`.
- [ ] **Step 6:** Create `modules/sync/index.ts` re-exporting `syncHandlers`, `wsClient` singleton, types.
- [ ] **Step 7:** Re-wire `background/observation-handler.ts` callers to send `ENQUEUE_UPLOAD` messages. The handler itself moves into `modules/observations` next phase.
- [ ] **Step 8:** Delete `background/shield-ws.ts`'s transport halves; leave a stub temporarily importing from `@/modules/sync/ws-client`. (Stub deleted in Task 5.4 once shield migrates.)
- [ ] **Step 9:** Run tests + build. Expect pass.
- [ ] **Step 10:** Commit: `git add -A && git commit -m "refactor(extension): migrate sync (ws + upload-queue + api-client) into modules/sync"`

### Task 5.3: Migrate `observations` module

**Source files consumed:** `content-scripts/observation.collector.ts`, `repositories/local-observation.repo.ts`, `repositories/local-account.repo.ts`, `background/observation-handler.ts`, `background/dp-noise.ts`.
**Target files created:**

- `modules/observations/index.ts`
- `modules/observations/types.ts`
- `modules/observations/collector.ts`
- `modules/observations/hasher.ts`
- `modules/observations/dp-noise.ts` (applies noise) + canonical `shared/crypto/dp-noise.ts` (primitive — already exists)
- `modules/observations/observation.repo.ts` (renamed from local-observation.repo.ts; account ops absorbed or split)
- `modules/observations/account.repo.ts`
- `modules/observations/upload.ts`
- `modules/observations/handlers.ts`

- [ ] **Step 1:** Delete `extension/src/background/dp-noise.ts` (duplicate). Verify the single canonical copy lives at `extension/src/shared/crypto/dp-noise.ts`. Add `modules/observations/dp-noise.ts` that imports the primitive and applies it to `RawObservation`'s engagement fields.
- [ ] **Step 2:** Move `repositories/local-observation.repo.ts` → `modules/observations/observation.repo.ts`. Lift all inline SQL strings to named const exports at file-top for readability.
- [ ] **Step 3:** Move `repositories/local-account.repo.ts` → `modules/observations/account.repo.ts` (same treatment). Remove the now-empty `extension/src/repositories/` directory.
- [ ] **Step 4:** Move `content-scripts/observation.collector.ts` → `modules/observations/collector.ts`. Update imports.
- [ ] **Step 5:** Create `modules/observations/hasher.ts` (currently inline in collector + observation-handler). Centralize HMAC-hashing of post/author IDs + text.
- [ ] **Step 6:** Create `modules/observations/upload.ts` — translates a `StoredObservation` into the `ENQUEUE_UPLOAD` envelope and sends it via `chrome.runtime.sendMessage`.
- [ ] **Step 7:** Create `modules/observations/handlers.ts` with `COLLECT_OBSERVATION`, `GET_OBSERVATION_STATS`. Move handler bodies from `background/observation-handler.ts`.
- [ ] **Step 8:** Create `modules/observations/index.ts`. Re-export.
- [ ] **Step 9:** Delete `background/observation-handler.ts` and `background/dp-noise.ts`.
- [ ] **Step 10:** Move tests:
  - `tests/repositories.test.ts` → `tests/modules/observations-repos.test.ts`
  - `tests/observation-collector.test.ts` → `tests/modules/observations-collector.test.ts`
  - `tests/dp-noise.test.ts` → `tests/modules/observations-dp-noise.test.ts`
  - `tests/hmac.test.ts` stays under shared (it's the primitive)
- [ ] **Step 11:** Run tests + build. Expect pass.
- [ ] **Step 12:** Commit: `git add -A && git commit -m "refactor(extension): migrate observations into modules/observations"`

### Task 5.4: Migrate `shield` module (largest decomposition)

**Source files consumed:** `content-scripts/shield-overlay.ts` (632 LOC), `background/shield-cache.ts`, `background/shield-score-sync.ts`, `background/shield-audit.ts`, remainder of `background/shield-ws.ts` (the decode + dispatch half).
**Target files created:**

- `modules/shield/index.ts`
- `modules/shield/types.ts`
- `modules/shield/score-cache.ts`
- `modules/shield/feed-observer.ts`
- `modules/shield/overlay-renderer.ts`
- `modules/shield/score-sync.ts`
- `modules/shield/audit.ts`
- `modules/shield/handlers.ts`

- [ ] **Step 1:** Read `content-scripts/shield-overlay.ts` in full. Identify three concerns:
  - MutationObserver lifecycle + popstate handler + element WeakMap → `feed-observer.ts`
  - DOM-writing render path (hide/blur/warn) → `overlay-renderer.ts`
  - In-memory cache + debounce → moved into `score-cache.ts` (combined with KV-backed cache from `shield-cache.ts`)
- [ ] **Step 2:** Create `modules/shield/score-cache.ts` consolidating `background/shield-cache.ts` and the in-memory cache from `shield-overlay.ts`. KV backing via `shieldCacheStore`.
- [ ] **Step 3:** Create `modules/shield/feed-observer.ts` exposing `startFeedObserver({ onPostVisible })` / `stopFeedObserver()`. No DOM writes inside — only emits events.
- [ ] **Step 4:** Create `modules/shield/overlay-renderer.ts` exposing `applyDecision(node, decision)`. Pure DOM writes, no observation.
- [ ] **Step 5:** Create `modules/shield/score-sync.ts` — owns the WS message decode (the half that stayed behind from `shield-ws.ts` in Task 5.2). Consumes `wsClient.onMessage()` and routes shield-typed messages into the cache + emits `SHIELD_SCORES_UPDATED` events. Also owns `background/shield-score-sync.ts` logic (now obsolete file).
- [ ] **Step 6:** Move `background/shield-audit.ts` → `modules/shield/audit.ts`, replace raw chrome.storage with `auditStore`.
- [ ] **Step 7:** Create `modules/shield/handlers.ts`: `GET_SHIELD_DECISION`, `SHIELD_FEEDBACK`, `INVALIDATE_SHIELD_CACHE`.
- [ ] **Step 8:** Create `modules/shield/index.ts` re-exporting public surface: `startFeedObserver`, `stopFeedObserver`, `applyDecision`, `shieldHandlers`, `startShieldScoreSync()`.
- [ ] **Step 9:** Delete `content-scripts/shield-overlay.ts`, `background/shield-cache.ts`, `background/shield-score-sync.ts`, `background/shield-audit.ts`, and the stub left from Task 5.2 in `background/shield-ws.ts`.
- [ ] **Step 10:** Re-wire `content-scripts/bootstrap.ts` to use the new shield module (this file moves to entry/ in Phase 6).
- [ ] **Step 11:** Move/add tests: `tests/feed-overlay.test.ts` → `tests/modules/shield-overlay.test.ts` (adapt). Add `tests/modules/shield-score-cache.test.ts` + `tests/modules/shield-feed-observer.test.ts` + `tests/modules/shield-overlay-renderer.test.ts` covering the new units.
- [ ] **Step 12:** Run tests + build. Expect pass.
- [ ] **Step 13:** Commit: `git add -A && git commit -m "refactor(extension): migrate shield into modules/shield with split feed-observer, renderer, score-cache"`

### Task 5.5: Migrate `diagnostics` module

**Source files consumed:** `background/rpc-handler.ts` (stats portions), parts of `background/message-router.ts` (badge / stats logic), `background/handle-resolver.ts`, debug-stats code currently inline in popup.
**Target files created:**

- `modules/diagnostics/index.ts`
- `modules/diagnostics/types.ts`
- `modules/diagnostics/stats-collector.ts`
- `modules/diagnostics/audit-log.ts` (if not absorbed by `modules/shield/audit.ts` — review and decide; merge if shield-only)
- `modules/diagnostics/handlers.ts`

- [ ] **Step 1:** Inventory diagnostics-shaped logic by reading the three source files top-to-bottom (5-10 min).
- [ ] **Step 2:** Create `modules/diagnostics/stats-collector.ts` exposing `collectDebugStats(): Promise<DebugStats>`. Pulls from observation repo + KV namespaces.
- [ ] **Step 3:** Create `modules/diagnostics/handlers.ts` with `GET_DEBUG_STATS`, `GET_AUDIT_LOG`, `RESOLVE_HANDLE`.
- [ ] **Step 4:** Create `modules/diagnostics/index.ts`.
- [ ] **Step 5:** Delete `background/rpc-handler.ts` and `background/handle-resolver.ts`.
- [ ] **Step 6:** Run tests + build. Expect pass.
- [ ] **Step 7:** Commit: `git add -A && git commit -m "refactor(extension): migrate diagnostics into modules/diagnostics"`

---

## Phase 6 — Entry Points & Composition Roots

### Task 6.1: Move + thin service-worker

**Files:**

- Modify-then-move: `extension/src/background/service-worker.ts` → `extension/src/entry/service-worker.ts`
- Modify: `extension/manifest.json` (update `background.service_worker` path → `src/entry/service-worker.ts`)
- Modify: `extension/vite.config.ts` if it references the old path

- [ ] **Step 1:** Read current `background/service-worker.ts` (204 LOC). It already wires modules and starts the router — but the router is the old 590-LOC monolith.
- [ ] **Step 2:** Rewrite `entry/service-worker.ts` to:

  ```ts
  import { createRouter } from '@/messaging/router';
  import { configHandlers } from '@/modules/config';
  import { syncHandlers, startSync } from '@/modules/sync';
  import { observationHandlers } from '@/modules/observations';
  import { shieldHandlers, startShieldScoreSync } from '@/modules/shield';
  import { diagnosticsHandlers } from '@/modules/diagnostics';
  import { openSqlite } from '@/storage/sqlite/driver';
  import { runMigrations } from '@/storage/sqlite/migration-runner';

  (async () => {
    const db = await openSqlite();
    await runMigrations(db);

    const router = createRouter();
    router.register(
      configHandlers,
      syncHandlers,
      observationHandlers,
      shieldHandlers,
      diagnosticsHandlers
    );
    router.listen();

    await startSync();
    startShieldScoreSync();
  })();
  ```

- [ ] **Step 3:** Update `manifest.json`: `"background": { "service_worker": "src/entry/service-worker.ts", "type": "module" }`.
- [ ] **Step 4:** Delete the original `background/service-worker.ts` and the now-orphan `background/message-router.ts` and `background/message-policy.ts` (verify the policy logic was absorbed by the router-error mapping — if not, it lives in `messaging/policy.ts`).
- [ ] **Step 5:** Run `pnpm -C extension build` + `pnpm -C extension test`. Expect pass.
- [ ] **Step 6:** Commit: `git add -A && git commit -m "refactor(extension/entry): thin service-worker composition root"`

### Task 6.2: Move content scripts

**Files:**

- Move: `content-scripts/bootstrap.ts` → `entry/content-scripts/x-feed.ts`
- Move: `content-scripts/dashboard-bridge.ts` → `entry/content-scripts/dashboard-bridge.ts`
- Move: `content-scripts/x-api-interceptor.ts` → `entry/content-scripts/x-interceptor.ts`
- Move: `content-scripts/x-api-parser.ts` → `platform/twitter/twitter.api-parser.ts`
- Move: `content-scripts/feed-filter.ts` → `modules/shield/feed-filter.ts` (or absorb into score-cache)
- Move: `content-scripts/dom-filter.ts` → `platform/twitter/twitter.dom.ts` (DOM helpers are platform-specific)
- Move: `content-scripts/interaction-reporter.ts` → `modules/diagnostics/interaction-reporter.ts`
- Move: `content-scripts/ui/feed-overlay.ts` → `modules/shield/feed-overlay.ts` (visual portion)
- Modify: `extension/manifest.json` and `extension/manifest.firefox.json` (update content_scripts paths)
- Modify: `extension/vite.interceptor.config.ts` (update interceptor entry path)

- [ ] **Step 1:** Move each file with `git mv` to preserve history.
- [ ] **Step 2:** Fix all imports within the moved files and across the codebase. Run `pnpm -C extension exec tsc --noEmit` to find broken imports.
- [ ] **Step 3:** Update `manifest.json` content_scripts entries:
  ```jsonc
  "content_scripts": [
    { "matches": ["https://x.com/*", "https://twitter.com/*"], "js": ["src/entry/content-scripts/x-feed.ts"], "run_at": "document_idle" },
    { "matches": ["http://localhost/*", "https://*.dissipate.io/*"], "js": ["src/entry/content-scripts/dashboard-bridge.ts"], "run_at": "document_idle" }
  ]
  ```
- [ ] **Step 4:** Update `vite.interceptor.config.ts` so its entry is `src/entry/content-scripts/x-interceptor.ts`.
- [ ] **Step 5:** Mirror the manifest changes in `manifest.firefox.json`.
- [ ] **Step 6:** Run `pnpm -C extension build` + `pnpm -C extension test`. Expect pass.
- [ ] **Step 7:** Commit: `git add -A && git commit -m "refactor(extension/entry): relocate content scripts to entry/ and platform-specific files to platform/twitter/"`

### Task 6.3: Move popup

**Files:**

- Move: `src/popup/popup.html` → `src/entry/popup/popup.html`
- Move: `src/popup/popup.ts` → `src/entry/popup/popup.ts`
- Modify: `extension/manifest.json` action.default_popup
- Modify: `src/entry/popup/popup.ts` to delegate to `modules/diagnostics` (replace direct stats queries with `chrome.runtime.sendMessage({ type: 'GET_DEBUG_STATS' })`)

- [ ] **Step 1:** Move files.
- [ ] **Step 2:** Replace the inlined stats-gathering with a sendMessage to `GET_DEBUG_STATS`.
- [ ] **Step 3:** Update manifest paths.
- [ ] **Step 4:** Build + test. Expect pass.
- [ ] **Step 5:** Commit: `git add -A && git commit -m "refactor(extension/entry): relocate popup; popup delegates stats to diagnostics module"`

---

## Phase 7 — Platform Consolidation

### Task 7.1: Build platform contract + registry; move twitter

**Files:**

- Create: `extension/src/platform/platform.contract.ts`
- Create: `extension/src/platform/platform.registry.ts`
- Move: `content-scripts/adapters/twitter.adapter.ts` → `platform/twitter/twitter.adapter.ts`
- Move: `content-scripts/adapters/platform-adapter.interface.ts` content → merged into `platform/platform.contract.ts`
- Delete: `content-scripts/adapters/adapter.registry.ts` (consolidated into `platform.registry.ts`)
- Create: `platform/twitter/twitter.selectors.ts` (extract hard-coded selectors from `twitter.adapter.ts` and `feed-observer.ts`)
- Move: `content-scripts/x-api-parser.ts` → `platform/twitter/twitter.api-parser.ts` (if not already moved in 6.2)

- [ ] **Step 1:** Define `PlatformAdapter` interface in `platform.contract.ts`. Reuse field names from the existing `platform-adapter.interface.ts`.
- [ ] **Step 2:** Define `platformRegistry` with `register(adapter)`, `resolve(hostname)`, `current()` methods in `platform.registry.ts`.
- [ ] **Step 3:** Move adapter file with `git mv`. Refactor `twitter.adapter.ts` to implement the contract; extract its selector constants to `twitter.selectors.ts`.
- [ ] **Step 4:** Delete obsolete `content-scripts/adapters/` directory.
- [ ] **Step 5:** Update `entry/content-scripts/x-feed.ts` to import the adapter from `@/platform/twitter` and register it with the registry.
- [ ] **Step 6:** Move `tests/twitter-adapter.test.ts` → `tests/platform/twitter-adapter.test.ts`.
- [ ] **Step 7:** Run tests + build. Expect pass.
- [ ] **Step 8:** Commit: `git add -A && git commit -m "refactor(extension/platform): build platform/ axis; twitter consolidated"`

---

## Phase 8 — Cleanup & Documentation

### Task 8.1: Delete dead code

**Files:**

- Delete: `extension/src/workers/pipeline.worker.ts`
- Delete: `extension/src/workers/` (empty directory)
- Delete: `extension/src/analysis/tier1-analysis.ts` (if absorbed by `modules/diagnostics` — verify by grep)
- Delete: `extension/src/background/` (should be empty by now)
- Delete: `extension/src/content-scripts/` (should be empty by now)
- Delete: `extension/src/repositories/` (should be empty by now)
- Delete: `extension/docs/kv-inventory.md` (the temp doc from Task 3.2)
- Modify: `extension/vite.config.ts` — remove the rollupOptions entry for `pipeline.worker.ts`

- [ ] **Step 1:** Confirm `extension/src/workers/pipeline.worker.ts` has zero references: `grep -rn "pipeline.worker\|pipelineWorker" extension/src extension/manifest.json extension/vite.config.ts`.
- [ ] **Step 2:** Delete files and the orphaned directories.
- [ ] **Step 3:** Update `vite.config.ts`.
- [ ] **Step 4:** Verify `find extension/src -type d` shows only the target tree (no `background/`, `content-scripts/`, `repositories/`, `workers/`).
- [ ] **Step 5:** Run tests + build. Expect pass.
- [ ] **Step 6:** Commit: `git add -A && git commit -m "chore(extension): delete dead code and orphaned directories"`

### Task 8.2: Flip ESLint to error-mode

**Files:**

- Modify: `extension/eslint.config.ts`
- Modify: `extension/package.json` (CI script)

- [ ] **Step 1:** Replace all `'warn'` severities in `eslint.config.ts` with `'error'`.
- [ ] **Step 2:** Run `pnpm -C extension lint`. Fix any remaining violations (should be near-zero after the refactor; common straggler is `import/order`).
- [ ] **Step 3:** Commit: `git add -A && git commit -m "chore(extension): flip eslint to error-mode after refactor"`

### Task 8.3: Write `README.md` and `ARCHITECTURE.md`

**Files:**

- Create: `extension/README.md`
- Create: `extension/ARCHITECTURE.md`

- [ ] **Step 1:** `README.md` covers: prerequisites (pnpm, Node), install (`pnpm -C extension install`), dev (`pnpm -C extension dev`), build (`pnpm -C extension build`), test (`pnpm -C extension test`), lint (`pnpm -C extension lint`), load-unpacked instructions for Chrome and Firefox.
- [ ] **Step 2:** `ARCHITECTURE.md` covers: module map (the directory tree from the spec §5.1), data-flow example (the observation-collection flow from spec §5.5), messaging contract (the router/handler pattern), storage policy (the schema/migrations split + KV namespace policy), naming conventions table (from spec §6), how to add: a new message type, a new KV namespace, a new SQL migration, a new feature module.
- [ ] **Step 3:** Commit: `git add -A && git commit -m "docs(extension): add README and ARCHITECTURE"`

---

## Phase 9 — Final Verification

### Task 9.1: Full green-build verification

- [ ] **Step 1:** `pnpm -C extension lint`. Expect zero errors, zero warnings.
- [ ] **Step 2:** `pnpm -C extension exec tsc --noEmit`. Expect zero errors.
- [ ] **Step 3:** `pnpm -C extension test`. Expect all suites green.
- [ ] **Step 4:** `pnpm -C extension build`. Expect successful build with both vite configs.
- [ ] **Step 5:** `find extension/src -type f | wc -l` and `find extension/src -type d | sort` — verify the tree matches spec §5.1.
- [ ] **Step 6:** Run `git log --oneline refactor/extension-structure-and-naming ^main` and confirm each phase's commits are present and message-conventional.
- [ ] **Step 7:** Push the branch: `git push -u origin refactor/extension-structure-and-naming`.
- [ ] **Step 8:** Open PR via `gh pr create`.

---

## Self-Review (write-time)

- **Spec coverage:** §1 (problem) → solved across Phases 2-7. §2 goals 1-7 → mapped: G1 modules (Phase 5), G2 storage (Phases 2-3), G3 decompositions (Phase 5 tasks), G4 conventions (Task 1.2, 8.2), G5 thin router (Phase 4), G6 platform axis (Phase 7), G7 docs (Task 8.3). §3 non-goals respected: no behavior change, no monorepo sharing. §6 conventions enforced (Task 1.2 + 1.3 ESLint rules). §7 hot-file decomposition mapping → covered in Tasks 5.1-5.5 explicit splits. §10 phases → 1:1 with this plan's Phases 1-9.
- **Placeholders:** none. Each code-bearing step shows the code or the precise edit.
- **Type consistency:** `SqliteDriver` used identically in Tasks 2.3, 2.5, 2.7. `KVStore<T>` used identically in 3.1, 3.3. `MessageEnvelope` referenced consistently in 4.1, 4.3, 4.4, 6.1. `HandlerMap`/`defineHandlers`/`mergeHandlers` consistent in 4.2-4.4 and 5.x.
- **Ambiguities resolved:**
  - Task 5.2 Step 4 explicitly chose "messages, not imports" for cross-module access from `api-client` to `config`.
  - Task 5.5 Step 1 calls out the audit-log location decision (merge into shield or keep in diagnostics).
  - Task 6.2 dom-filter.ts placement: platform/twitter (DOM is platform-specific).
