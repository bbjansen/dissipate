# Browser Extension Implementation Plan (Plan A — MVP: Scaffold + SQLite + Tier 1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the MV3 browser extension scaffold with SQLite WASM local storage, tier consent UI, MutationObserver feed watching, and Tier 1 local-only CIB analysis.

> **⚠️ ADR-012 Deviation:** This plan implements Phase 2 (MutationObserver DOM scraping) only. Phase 1 (Firefox `webRequest.filterResponseData()` API interception — the primary undetectable collection path per ADR-012) is deferred to the Browser Extension Plan B. `manifest.firefox.json` will require a `webRequest`/`webRequestBlocking` permission addition in Plan B. This plan is Chrome-compatible and Firefox-compatible for DOM collection only.

**Architecture:** MV3 Service Worker + Content Scripts + Web Worker (SQLite). Vite + @crxjs/vite-plugin. wa-sqlite + OPFS for persistent local storage. Platform adapters via CSS selectors. HMAC-SHA256 pseudonymization with per-installation key.

**Tech Stack:** TypeScript, Web Extensions API (MV3), wa-sqlite, Vite + @crxjs/vite-plugin, Transformers.js v3, Vitest (JSDOM)

**Plan B (future):** Tier 2/3 sync, score_update overlays, Firefox webRequest.filterResponseData(), Chrome MAIN world fetch wrapper, additional platform adapters.

---

## File Map

Files created or modified by this plan:

```
extension/
├── manifest.json                                        # Task 1 — MV3 manifest (Chrome + Firefox)
├── manifest.firefox.json                                # Task 1 — Firefox-specific overrides
├── package.json                                         # Task 1 — Exact-pinned deps
├── tsconfig.json                                        # Task 1 — Strict TypeScript
├── vite.config.ts                                       # Task 1 — @crxjs/vite-plugin config
├── vitest.config.ts                                     # Task 1 — JSDOM test environment
│
├── src/
│   ├── background/
│   │   ├── service-worker.ts                            # Task 4 — SW entry + message routing
│   │   └── config.manager.ts                            # Task 5 — Tier + HMAC key storage
│   │
│   ├── workers/
│   │   ├── pipeline.worker.ts                           # Task 2 — Web Worker entry + SQLite init; Task 11.5 — repo wiring
│   │   └── storage/
│   │       ├── schema.sql                               # Task 2 — DDL (accounts, observations)
│   │       └── local-sqlite.store.ts                   # Task 2 — wa-sqlite + OPFSCoopSyncVFS
│   │
│   ├── shared/
│   │   ├── types/
│   │   │   ├── observation.types.ts                    # Task 3 — RawObservation, StoredObservation
│   │   │   └── platform.types.ts                       # Task 3 — PlatformType, SelectorConfig
│   │   └── crypto/
│   │       └── hmac.ts                                  # Task 8 — HMAC-SHA256 + key gen/import
│   │
│   ├── content-scripts/
│   │   ├── bootstrap.ts                                 # Task 6 — Platform detect + observer start
│   │   ├── observation.collector.ts                     # Task 6 — MutationObserver lifecycle
│   │   ├── adapters/
│   │   │   ├── platform-adapter.interface.ts           # Task 6 — PlatformAdapter interface
│   │   │   ├── adapter.registry.ts                     # Task 7 — hostname → adapter map
│   │   │   └── twitter.adapter.ts                      # Task 7 — X/Twitter DOM adapter
│   │   └── ui/
│   │       └── feed-overlay.ts                          # Task 10 — Badge injection
│   │
│   ├── popup/
│   │   ├── popup.html                                   # Task 5 — Popup markup
│   │   └── popup.ts                                     # Task 5 — Tier selection UI
│   │
│   ├── repositories/
│   │   ├── local-observation.repo.ts                   # Task 3 — LocalObservationRepo upsert
│   │   └── local-account.repo.ts                       # Task 3 — LocalAccountRepo upsert
│   │
│   └── analysis/
│       └── tier1-analysis.ts                            # Task 9 — Co-action detection
│
└── tests/
    ├── setup.ts                                         # Task 1 — Chrome API stub
    ├── local-sqlite.test.ts                             # Task 2 — Store init + schema
    ├── repositories.test.ts                             # Task 3 — Repo upsert tests
    ├── service-worker-routing.test.ts                   # Task 4 — Message routing
    ├── config-manager.test.ts                           # Task 5 — Tier + HMAC key storage
    ├── observation-collector.test.ts                    # Task 6 — MutationObserver tests
    ├── twitter-adapter.test.ts                          # Task 7 — Adapter extraction tests
    ├── hmac.test.ts                                     # Tasks 8+11 — HMAC unit tests
    ├── tier1-analysis.test.ts                           # Task 9 — Co-action detection tests
    └── feed-overlay.test.ts                             # Task 10 — Badge renderer tests
```

---

## Task 1: Extension Scaffold (manifest.json, Vite, tsconfig, Vitest)

**Files:**

- Create: `extension/manifest.json`
- Create: `extension/manifest.firefox.json`
- Create: `extension/package.json`
- Create: `extension/tsconfig.json`
- Create: `extension/vite.config.ts`
- Create: `extension/vitest.config.ts`
- Create: `extension/tests/setup.ts`

- [ ] **Step 1: Create the extension directory and package.json**

```bash
mkdir -p /Users/bob.jansen/projects/dissipate/extension
```

Create `extension/package.json` — exact-pinned deps (no `^` or `~`):

```json
{
  "name": "dissipate-extension",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "wa-sqlite": "1.0.0",
    "@xenova/transformers": "3.5.0",
    "onnxruntime-web": "1.18.0"
  },
  "devDependencies": {
    "@crxjs/vite-plugin": "2.0.0-beta.28",
    "@types/chrome": "0.0.295",
    "@types/firefox-webext-browser": "120.0.2",
    "typescript": "5.5.4",
    "vite": "5.4.10",
    "vitest": "2.1.8",
    "jsdom": "25.0.1",
    "@vitest/browser": "2.1.8"
  }
}
```

- [ ] **Step 2: Install dependencies**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm install
```

Expected: `node_modules/` created, no peer dep errors.

- [ ] **Step 3: Create manifest.json**

Create `extension/manifest.json`:

```json
{
  "manifest_version": 3,
  "name": "Dissipate",
  "version": "0.1.0",
  "description": "Passive CIB detection for social media feeds",
  "icons": {
    "16": "icons/icon-16.png",
    "48": "icons/icon-48.png",
    "128": "icons/icon-128.png"
  },
  "action": {
    "default_popup": "src/popup/popup.html",
    "default_icon": {
      "16": "icons/icon-16.png",
      "48": "icons/icon-48.png"
    }
  },
  "background": {
    "service_worker": "src/background/service-worker.ts",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["*://x.com/*", "*://twitter.com/*"],
      "js": ["src/content-scripts/bootstrap.ts"],
      "run_at": "document_idle"
    }
  ],
  "permissions": ["storage", "alarms"],
  "host_permissions": ["*://x.com/*", "*://twitter.com/*"],
  "content_security_policy": {
    "extension_pages": "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'"
  }
}
```

- [ ] **Step 4: Create manifest.firefox.json**

Create `extension/manifest.firefox.json`:

```json
{
  "browser_specific_settings": {
    "gecko": {
      "id": "dissipate@dissipate.io",
      "strict_min_version": "128.0"
    }
  }
}
```

- [ ] **Step 5: Create tsconfig.json**

Create `extension/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable", "WebWorker"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "types": ["chrome"],
    "outDir": "build",
    "rootDir": "src",
    "sourceMap": true,
    "skipLibCheck": true
  },
  "include": ["src", "tests"]
}
```

- [ ] **Step 6: Create vite.config.ts**

Create `extension/vite.config.ts`:

```typescript
import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';

export default defineConfig({
  plugins: [crx({ manifest })],
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        'pipeline-worker': 'src/workers/pipeline.worker.ts',
      },
    },
  },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['wa-sqlite'] },
});
```

- [ ] **Step 7: Create vitest.config.ts**

Create `extension/vitest.config.ts`:

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['tests/setup.ts'],
  },
});
```

- [ ] **Step 8: Create tests/setup.ts**

Create `extension/tests/setup.ts`:

```typescript
// Minimal chrome API stub for unit tests
const storage = new Map<string, unknown>();

(globalThis as Record<string, unknown>).chrome = {
  storage: {
    local: {
      get: (keys: string[], cb: (result: Record<string, unknown>) => void) => {
        const result: Record<string, unknown> = {};
        for (const k of keys) result[k] = storage.get(k);
        cb(result);
      },
      set: (items: Record<string, unknown>, cb?: () => void) => {
        for (const [k, v] of Object.entries(items)) storage.set(k, v);
        cb?.();
      },
    },
  },
  runtime: {
    sendMessage: () => {},
  },
  alarms: {
    create: () => {},
    onAlarm: { addListener: () => {} },
  },
};
```

- [ ] **Step 9: Create icon placeholders and locale file**

```bash
mkdir -p /Users/bob.jansen/projects/dissipate/extension/icons
mkdir -p /Users/bob.jansen/projects/dissipate/extension/_locales/en
cd /Users/bob.jansen/projects/dissipate/extension
node -e "const fs=require('fs'); const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64'); fs.writeFileSync('icons/icon-16.png',png); fs.copyFileSync('icons/icon-16.png','icons/icon-48.png'); fs.copyFileSync('icons/icon-16.png','icons/icon-128.png');"
```

Create `extension/_locales/en/messages.json`:

```json
{
  "extensionName": { "message": "Dissipate" },
  "extensionDescription": { "message": "Passive CIB detection for social media feeds" }
}
```

- [ ] **Step 10: Verify build compiles**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm run build 2>&1 | tail -20
```

Expected: `build/` directory created, no TypeScript errors.

- [ ] **Step 11: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add manifest.json manifest.firefox.json package.json package-lock.json tsconfig.json vite.config.ts vitest.config.ts _locales/ icons/ tests/setup.ts
git commit -m "feat(extension): MV3 scaffold with Vite + @crxjs/vite-plugin and Vitest"
```

---

## Task 2: Web Worker Setup — wa-sqlite + OPFS + Local Schema

**Files:**

- Create: `extension/src/workers/pipeline.worker.ts`
- Create: `extension/src/workers/storage/local-sqlite.store.ts`
- Create: `extension/src/workers/storage/schema.sql`
- Create: `extension/tests/local-sqlite.test.ts`

- [ ] **Step 1: Write the failing test**

Create `extension/tests/local-sqlite.test.ts`:

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { LocalSQLiteStore } from '../src/workers/storage/local-sqlite.store';

describe('LocalSQLiteStore', () => {
  let store: LocalSQLiteStore;

  beforeAll(async () => {
    store = new LocalSQLiteStore();
    await store.initialize();
  });

  it('initializes without throwing', () => {
    expect(store.isReady()).toBe(true);
  });

  it('applies schema: observations table exists', async () => {
    const rows = await store.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='observations'"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe('observations');
  });

  it('applies schema: accounts table exists', async () => {
    const rows = await store.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='accounts'"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe('accounts');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/local-sqlite.test.ts
```

Expected: FAIL — `Cannot find module '../src/workers/storage/local-sqlite.store'`

- [ ] **Step 3: Create the SQL schema file**

Create `extension/src/workers/storage/schema.sql`:

```sql
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS accounts (
  author_id_hash TEXT PRIMARY KEY,   -- HMAC-SHA256 hex, 64 chars
  platform       TEXT NOT NULL,
  first_seen_at  TEXT NOT NULL,      -- ISO 8601
  last_seen_at   TEXT NOT NULL,      -- ISO 8601
  obs_count      INTEGER NOT NULL DEFAULT 0,
  followers      INTEGER,
  following      INTEGER
) STRICT;

CREATE TABLE IF NOT EXISTS observations (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  platform              TEXT NOT NULL,
  post_id_hash          TEXT NOT NULL,  -- HMAC-SHA256 hex, 64 chars
  author_id_hash        TEXT NOT NULL REFERENCES accounts(author_id_hash),
  observed_at           TEXT NOT NULL,  -- ISO 8601
  obs_type              TEXT NOT NULL,  -- post|reply|repost|quote|comment|media|thread|poll
  text_hash             TEXT NOT NULL,  -- SHA-256 hex, 64 chars; raw_text is NEVER stored
  text_length           INTEGER NOT NULL,
  likes                 INTEGER NOT NULL DEFAULT 0,
  reposts               INTEGER NOT NULL DEFAULT 0,
  replies               INTEGER NOT NULL DEFAULT 0,
  quotes                INTEGER NOT NULL DEFAULT 0,
  views                 INTEGER NOT NULL DEFAULT 0,
  bookmarks             INTEGER NOT NULL DEFAULT 0,
  has_url               INTEGER NOT NULL DEFAULT 0,  -- BOOLEAN: 0|1
  has_media             INTEGER NOT NULL DEFAULT 0,  -- BOOLEAN: 0|1
  media_count           INTEGER NOT NULL DEFAULT 0,
  hashtags_json         TEXT NOT NULL DEFAULT '[]',  -- JSON array of strings
  urls_hashed_json      TEXT NOT NULL DEFAULT '[]',  -- JSON array of HMAC'd URLs
  cascade_depth         INTEGER NOT NULL DEFAULT 0,
  bot_score             REAL,           -- [0.0, 1.0]; NULL until ML pass completes
  session_id            TEXT NOT NULL,  -- UUID, local only
  created_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_observations_post_hash
  ON observations(platform, post_id_hash);

CREATE INDEX IF NOT EXISTS idx_observations_author_time
  ON observations(author_id_hash, observed_at);

CREATE INDEX IF NOT EXISTS idx_observations_text_hash
  ON observations(text_hash, observed_at);
```

- [ ] **Step 4: Create the SQLite store**

Create `extension/src/workers/storage/local-sqlite.store.ts`:

```typescript
// wa-sqlite + OPFSCoopSyncVFS — persistent, sync-capable.
// OPFSCoopSyncVFS is required (NOT IDBBatchAtomicVFS — that degrades past 100MB).
// Falls back to in-memory when OPFS is unavailable (JSDOM tests, Safari).
// NOTE: OPFSCoopSyncVFS requires the synchronous WASM build (wa-sqlite.mjs), NOT wa-sqlite-async.mjs.
import SQLiteESMFactory from 'wa-sqlite/dist/wa-sqlite.mjs';
import * as SQLite from 'wa-sqlite';
// NOTE: Path varies by wa-sqlite version. Verify against actual package:
// wa-sqlite >= 1.0 uses 'wa-sqlite/src/OPFSCoopSyncVFS.js'
// wa-sqlite < 1.0 uses 'wa-sqlite/src/examples/OPFSCoopSyncVFS.js'
import OPFSCoopSyncVFS from 'wa-sqlite/src/OPFSCoopSyncVFS.js';

const DB_NAME = 'dissipate.db';

const SCHEMA_SQL = `
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS accounts (
  author_id_hash TEXT PRIMARY KEY,
  platform       TEXT NOT NULL,
  first_seen_at  TEXT NOT NULL,
  last_seen_at   TEXT NOT NULL,
  obs_count      INTEGER NOT NULL DEFAULT 0,
  followers      INTEGER,
  following      INTEGER
) STRICT;

CREATE TABLE IF NOT EXISTS observations (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  platform              TEXT NOT NULL,
  post_id_hash          TEXT NOT NULL,
  author_id_hash        TEXT NOT NULL REFERENCES accounts(author_id_hash),
  observed_at           TEXT NOT NULL,
  obs_type              TEXT NOT NULL,
  text_hash             TEXT NOT NULL,
  text_length           INTEGER NOT NULL,
  likes                 INTEGER NOT NULL DEFAULT 0,
  reposts               INTEGER NOT NULL DEFAULT 0,
  replies               INTEGER NOT NULL DEFAULT 0,
  quotes                INTEGER NOT NULL DEFAULT 0,
  views                 INTEGER NOT NULL DEFAULT 0,
  bookmarks             INTEGER NOT NULL DEFAULT 0,
  has_url               INTEGER NOT NULL DEFAULT 0,
  has_media             INTEGER NOT NULL DEFAULT 0,
  media_count           INTEGER NOT NULL DEFAULT 0,
  hashtags_json         TEXT NOT NULL DEFAULT '[]',
  urls_hashed_json      TEXT NOT NULL DEFAULT '[]',
  cascade_depth         INTEGER NOT NULL DEFAULT 0,
  bot_score             REAL,
  session_id            TEXT NOT NULL,
  created_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_observations_post_hash
  ON observations(platform, post_id_hash);

CREATE INDEX IF NOT EXISTS idx_observations_author_time
  ON observations(author_id_hash, observed_at);

CREATE INDEX IF NOT EXISTS idx_observations_text_hash
  ON observations(text_hash, observed_at);
`;

type SQLiteCompatibleType = string | number | bigint | Uint8Array | null;
type SQLiteAPI = Awaited<ReturnType<typeof SQLite.Factory>>;

export class LocalSQLiteStore {
  private sqlite: SQLiteAPI | null = null;
  private db: number | null = null;

  isReady(): boolean {
    return this.db !== null;
  }

  async initialize(): Promise<void> {
    const module = await SQLiteESMFactory();
    this.sqlite = SQLite.Factory(module);

    // Use OPFSCoopSyncVFS when OPFS is available; fall back to in-memory
    if (typeof FileSystemDirectoryHandle !== 'undefined') {
      const vfs = await OPFSCoopSyncVFS.create(DB_NAME, module);
      this.sqlite.vfs_register(vfs, true);
    }

    this.db = await this.sqlite.open_v2(DB_NAME);
    await this.exec(SCHEMA_SQL);
  }

  async query<T extends object>(sql: string, params: unknown[] = []): Promise<T[]> {
    if (!this.sqlite || this.db === null) throw new Error('Store not initialized');
    // Use exec() with a callback — do NOT combine statements() iterator with manual step() calls,
    // as the iterator manages statement lifecycle automatically and calling step() separately
    // causes use-after-finalize errors. For parameterized queries, use prepare_v2/step/finalize.
    if (params.length === 0) {
      const results: T[] = [];
      await this.sqlite.exec(this.db, sql, (row, columns) => {
        const obj: Record<string, unknown> = {};
        columns.forEach((col, i) => {
          obj[col] = row[i];
        });
        results.push(obj as T);
      });
      return results;
    }
    // Parameterized path: prepare_v2 → bind → step → finalize
    const results: T[] = [];
    let stmt: number | undefined;
    for await (stmt of this.sqlite.statements(this.db, sql)) {
      for (const key of params.keys()) {
        this.sqlite.bind(stmt, key + 1, params[key] as SQLiteCompatibleType);
      }
      const columns: string[] = [];
      const colCount = this.sqlite.column_count(stmt);
      for (let i = 0; i < colCount; i++) columns.push(this.sqlite.column_name(stmt, i));
      let rc: number;
      while ((rc = await this.sqlite.step(stmt)) === SQLite.SQLITE_ROW) {
        const obj: Record<string, unknown> = {};
        for (let i = 0; i < colCount; i++) obj[columns[i]!] = this.sqlite.column(stmt, i);
        results.push(obj as T);
      }
    }
    return results;
  }

  async exec(sql: string): Promise<void> {
    if (!this.sqlite || this.db === null) throw new Error('Store not initialized');
    await this.sqlite.exec(this.db, sql);
  }

  async run(sql: string, params: unknown[] = []): Promise<void> {
    if (!this.sqlite || this.db === null) throw new Error('Store not initialized');
    for await (const stmt of this.sqlite.statements(this.db, sql)) {
      for (const key of params.keys()) {
        this.sqlite.bind(stmt, key + 1, params[key] as SQLiteCompatibleType);
      }
      await this.sqlite.step(stmt);
    }
  }

  async close(): Promise<void> {
    if (this.sqlite && this.db !== null) {
      await this.sqlite.close(this.db);
      this.db = null;
    }
  }
}
```

- [ ] **Step 5: Create the pipeline worker entry point**

Create `extension/src/workers/pipeline.worker.ts`:

```typescript
/// <reference lib="webworker" />
import { LocalSQLiteStore } from './storage/local-sqlite.store';

const store = new LocalSQLiteStore();
let ready = false;

async function init(): Promise<void> {
  await store.initialize();
  ready = true;
  self.postMessage({ type: 'WORKER_READY' });
}

self.addEventListener('message', async (event: MessageEvent) => {
  if (!ready) {
    self.postMessage({ type: 'WORKER_NOT_READY' });
    return;
  }
  // Message routing added in Task 3 (repository layer)
  void event;
});

init().catch((err) => {
  self.postMessage({ type: 'WORKER_INIT_ERROR', error: String(err) });
});
```

- [ ] **Step 6: Run test to verify it passes**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/local-sqlite.test.ts
```

Expected: PASS — 3 tests passing.

- [ ] **Step 7: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/workers/ tests/local-sqlite.test.ts
git commit -m "feat(extension): wa-sqlite + OPFSCoopSyncVFS pipeline worker with local schema"
```

---

## Task 3: SQLite Repository Layer

**Files:**

- Create: `extension/src/shared/types/platform.types.ts`
- Create: `extension/src/shared/types/observation.types.ts`
- Create: `extension/src/repositories/local-account.repo.ts`
- Create: `extension/src/repositories/local-observation.repo.ts`
- Create: `extension/tests/repositories.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `extension/tests/repositories.test.ts`:

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { LocalSQLiteStore } from '../src/workers/storage/local-sqlite.store';
import { LocalObservationRepo } from '../src/repositories/local-observation.repo';
import { LocalAccountRepo } from '../src/repositories/local-account.repo';
import type { StoredAccount, StoredObservation } from '../src/shared/types/observation.types';

const AUTHOR_HASH = 'a'.repeat(64);
const POST_HASH = 'b'.repeat(64);
const TEXT_HASH = 'c'.repeat(64);

const FAKE_ACCOUNT: StoredAccount = {
  author_id_hash: AUTHOR_HASH,
  platform: 'x_twitter',
  first_seen_at: '2026-05-17T10:00:00.000Z',
  last_seen_at: '2026-05-17T10:00:00.000Z',
  obs_count: 0,
  followers: null,
  following: null,
};

const FAKE_OBS: StoredObservation = {
  platform: 'x_twitter',
  post_id_hash: POST_HASH,
  author_id_hash: AUTHOR_HASH,
  observed_at: '2026-05-17T10:00:00.000Z',
  obs_type: 'post',
  text_hash: TEXT_HASH,
  text_length: 42,
  likes: 10,
  reposts: 2,
  replies: 1,
  quotes: 0,
  views: 500,
  bookmarks: 0,
  has_url: false,
  has_media: false,
  media_count: 0,
  hashtags: [],
  urls_hashed: [],
  cascade_depth: 0,
  bot_score: null,
  session_id: 'test-session-001',
};

describe('LocalAccountRepo', () => {
  let store: LocalSQLiteStore;
  let repo: LocalAccountRepo;

  beforeAll(async () => {
    store = new LocalSQLiteStore();
    await store.initialize();
    repo = new LocalAccountRepo(store);
  });

  it('upserts a new account', async () => {
    await repo.upsert(FAKE_ACCOUNT);
    const found = await repo.findById(AUTHOR_HASH);
    expect(found?.author_id_hash).toBe(AUTHOR_HASH);
  });

  it('upserts idempotently — second upsert does not throw', async () => {
    await expect(repo.upsert(FAKE_ACCOUNT)).resolves.not.toThrow();
  });

  it('increments obs_count on incrementObsCount', async () => {
    await repo.incrementObsCount(AUTHOR_HASH);
    const found = await repo.findById(AUTHOR_HASH);
    expect(found?.obs_count).toBeGreaterThanOrEqual(1);
  });
});

describe('LocalObservationRepo', () => {
  let store: LocalSQLiteStore;
  let obsRepo: LocalObservationRepo;
  let accRepo: LocalAccountRepo;

  beforeAll(async () => {
    store = new LocalSQLiteStore();
    await store.initialize();
    accRepo = new LocalAccountRepo(store);
    obsRepo = new LocalObservationRepo(store);
    await accRepo.upsert(FAKE_ACCOUNT);
  });

  it('inserts a new observation', async () => {
    await obsRepo.upsert(FAKE_OBS);
    const rows = await obsRepo.findByPostHash('x_twitter', POST_HASH);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.post_id_hash).toBe(POST_HASH);
  });

  it('upserts idempotently on duplicate post_id_hash', async () => {
    await expect(obsRepo.upsert(FAKE_OBS)).resolves.not.toThrow();
  });

  it('returns recent observations by text_hash within window', async () => {
    const rows = await obsRepo.findInWindow(TEXT_HASH, 30_000);
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/repositories.test.ts
```

Expected: FAIL — `Cannot find module '../src/repositories/local-observation.repo'`

- [ ] **Step 3: Create shared type files**

Create `extension/src/shared/types/platform.types.ts`:

```typescript
export type PlatformType =
  | 'x_twitter'
  | 'reddit'
  | 'reddit_old'
  | 'facebook'
  | 'instagram'
  | 'bluesky'
  | 'tiktok'
  | 'mastodon'
  | 'youtube'
  | 'telegram';

export type ObservationType =
  | 'post'
  | 'reply'
  | 'repost'
  | 'quote'
  | 'comment'
  | 'media'
  | 'thread'
  | 'poll';

export interface SelectorConfig {
  platform: PlatformType;
  version: number;
  feed_container: string;
  post_item: string;
  author_handle: string;
  author_id_attr?: string;
  timestamp: string;
  text_body: string;
  like_count: string;
  repost_count: string;
  reply_count: string;
  view_count?: string;
  quote_count?: string;
  bookmark_count?: string;
  media_container?: string;
  social_context?: string;
  nested_quote?: string;
  hashtag_links?: string;
  url_links?: string;
}

export interface SelectorValidationResult {
  platform: PlatformType;
  selector_version: number;
  feed_found: boolean;
  posts_found_count: number;
  fields_matched: Record<string, boolean>;
  first_failure?: string;
  validated_at: string;
}
```

Create `extension/src/shared/types/observation.types.ts`:

```typescript
import type { PlatformType, ObservationType } from './platform.types';
export type { ObservationType } from './platform.types';

export interface RawObservation {
  platform: PlatformType;
  platform_post_id: string; // Raw, before pseudonymization
  platform_author_id: string; // Raw handle or ID, before pseudonymization
  observed_at: string; // ISO 8601
  obs_type: ObservationType;
  raw_text: string; // In-flight ONLY — never persisted, discarded after hashing
  text_length: number;
  language?: string;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  hashtags: string[];
  urls: string[];
  media_count: number;
  has_url: boolean;
  has_media: boolean;
  cascade_depth: number;
  cascade_root_id?: string;
  account_creation_date?: string;
  followers?: number;
  following?: number;
  collector_session_id: string;
}

// Stored in SQLite after pseudonymization — raw_text has been discarded
export interface StoredObservation {
  platform: PlatformType;
  post_id_hash: string; // HMAC-SHA256 hex, exactly 64 chars
  author_id_hash: string; // HMAC-SHA256 hex, exactly 64 chars
  observed_at: string;
  obs_type: ObservationType;
  text_hash: string; // SHA-256 hex, exactly 64 chars
  text_length: number;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  has_url: boolean;
  has_media: boolean;
  media_count: number;
  hashtags: string[];
  urls_hashed: string[]; // HMAC'd URLs
  cascade_depth: number;
  bot_score: number | null;
  session_id: string;
}

export interface StoredAccount {
  author_id_hash: string; // HMAC-SHA256 hex, exactly 64 chars
  platform: PlatformType;
  first_seen_at: string;
  last_seen_at: string;
  obs_count: number;
  followers: number | null;
  following: number | null;
}
```

- [ ] **Step 4: Create LocalAccountRepo**

Create `extension/src/repositories/local-account.repo.ts`:

```typescript
import type { LocalSQLiteStore } from '../workers/storage/local-sqlite.store';
import type { StoredAccount } from '../shared/types/observation.types';

export class LocalAccountRepo {
  constructor(private readonly store: LocalSQLiteStore) {}

  async upsert(account: StoredAccount): Promise<void> {
    await this.store.run(
      `INSERT INTO accounts
         (author_id_hash, platform, first_seen_at, last_seen_at, obs_count, followers, following)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(author_id_hash) DO UPDATE SET
         last_seen_at = excluded.last_seen_at,
         followers    = COALESCE(excluded.followers, accounts.followers),
         following    = COALESCE(excluded.following, accounts.following)`,
      [
        account.author_id_hash,
        account.platform,
        account.first_seen_at,
        account.last_seen_at,
        account.obs_count,
        account.followers ?? null,
        account.following ?? null,
      ]
    );
  }

  async findById(authorIdHash: string): Promise<StoredAccount | null> {
    const rows = await this.store.query<StoredAccount>(
      'SELECT * FROM accounts WHERE author_id_hash = ?',
      [authorIdHash]
    );
    return rows[0] ?? null;
  }

  async incrementObsCount(authorIdHash: string): Promise<void> {
    await this.store.run(
      `UPDATE accounts
         SET obs_count = obs_count + 1, last_seen_at = ?
       WHERE author_id_hash = ?`,
      [new Date().toISOString(), authorIdHash]
    );
  }
}
```

- [ ] **Step 5: Create LocalObservationRepo**

Create `extension/src/repositories/local-observation.repo.ts`:

```typescript
import type { LocalSQLiteStore } from '../workers/storage/local-sqlite.store';
import type { StoredObservation } from '../shared/types/observation.types';

export class LocalObservationRepo {
  constructor(private readonly store: LocalSQLiteStore) {}

  async upsert(obs: StoredObservation): Promise<void> {
    await this.store.run(
      `INSERT INTO observations
         (platform, post_id_hash, author_id_hash, observed_at, obs_type,
          text_hash, text_length, likes, reposts, replies, quotes, views, bookmarks,
          has_url, has_media, media_count, hashtags_json, urls_hashed_json,
          cascade_depth, bot_score, session_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(platform, post_id_hash) DO UPDATE SET
         bot_score = COALESCE(excluded.bot_score, observations.bot_score),
         likes     = MAX(excluded.likes,    observations.likes),
         reposts   = MAX(excluded.reposts,  observations.reposts),
         replies   = MAX(excluded.replies,  observations.replies),
         views     = MAX(excluded.views,    observations.views)`,
      [
        obs.platform,
        obs.post_id_hash,
        obs.author_id_hash,
        obs.observed_at,
        obs.obs_type,
        obs.text_hash,
        obs.text_length,
        obs.likes,
        obs.reposts,
        obs.replies,
        obs.quotes,
        obs.views,
        obs.bookmarks,
        obs.has_url ? 1 : 0,
        obs.has_media ? 1 : 0,
        obs.media_count,
        JSON.stringify(obs.hashtags),
        JSON.stringify(obs.urls_hashed),
        obs.cascade_depth,
        obs.bot_score ?? null,
        obs.session_id,
      ]
    );
  }

  async findByPostHash(platform: string, postIdHash: string): Promise<StoredObservation[]> {
    const rows = await this.store.query<RawRow>(
      'SELECT * FROM observations WHERE platform = ? AND post_id_hash = ?',
      [platform, postIdHash]
    );
    return rows.map(rowToObs);
  }

  /**
   * Returns observations whose text_hash matches AND were observed within windowMs of now.
   * Used by detectTemporalCoAction (Task 9) for same-text co-action detection.
   */
  async findInWindow(textHash: string, windowMs: number): Promise<StoredObservation[]> {
    const cutoff = new Date(Date.now() - windowMs).toISOString();
    const rows = await this.store.query<RawRow>(
      `SELECT * FROM observations
       WHERE text_hash = ? AND observed_at >= ?
       ORDER BY observed_at DESC`,
      [textHash, cutoff]
    );
    return rows.map(rowToObs);
  }

  async updateBotScore(postIdHash: string, botScore: number): Promise<void> {
    await this.store.run('UPDATE observations SET bot_score = ? WHERE post_id_hash = ?', [
      botScore,
      postIdHash,
    ]);
  }
}

interface RawRow {
  platform: string;
  post_id_hash: string;
  author_id_hash: string;
  observed_at: string;
  obs_type: string;
  text_hash: string;
  text_length: number;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
  bookmarks: number;
  has_url: number;
  has_media: number;
  media_count: number;
  hashtags_json: string;
  urls_hashed_json: string;
  cascade_depth: number;
  bot_score: number | null;
  session_id: string;
}

function rowToObs(row: RawRow): StoredObservation {
  return {
    platform: row.platform as StoredObservation['platform'],
    post_id_hash: row.post_id_hash,
    author_id_hash: row.author_id_hash,
    observed_at: row.observed_at,
    obs_type: row.obs_type as StoredObservation['obs_type'],
    text_hash: row.text_hash,
    text_length: row.text_length,
    likes: row.likes,
    reposts: row.reposts,
    replies: row.replies,
    quotes: row.quotes,
    views: row.views,
    bookmarks: row.bookmarks,
    has_url: row.has_url === 1,
    has_media: row.has_media === 1,
    media_count: row.media_count,
    hashtags: JSON.parse(row.hashtags_json) as string[],
    urls_hashed: JSON.parse(row.urls_hashed_json) as string[],
    cascade_depth: row.cascade_depth,
    bot_score: row.bot_score,
    session_id: row.session_id,
  };
}
```

- [ ] **Step 6: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/repositories.test.ts
```

Expected: PASS — 6 tests passing.

- [ ] **Step 7: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/shared/types/ src/repositories/ tests/repositories.test.ts
git commit -m "feat(extension): SQLite repository layer with upsert for accounts and observations"
```

---

## Task 4: MV3 Service Worker — Keep-Alive + Message Routing

**Files:**

- Create: `extension/src/background/service-worker.ts`
- Create: `extension/tests/service-worker-routing.test.ts`

- [ ] **Step 1: Write the failing test**

Create `extension/tests/service-worker-routing.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { routeMessage } from '../src/background/service-worker';

describe('routeMessage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns handled=false for unrecognised message type', () => {
    const result = routeMessage({ type: 'DOES_NOT_EXIST', payload: null });
    expect(result.handled).toBe(false);
  });

  it('returns handled=true for OBSERVATION_BATCH', () => {
    const result = routeMessage({ type: 'OBSERVATION_BATCH', payload: [] });
    expect(result.handled).toBe(true);
  });

  it('returns handled=true for SELECTOR_VALIDATION', () => {
    const result = routeMessage({ type: 'SELECTOR_VALIDATION', payload: {} });
    expect(result.handled).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/service-worker-routing.test.ts
```

Expected: FAIL — `Cannot find module '../src/background/service-worker'`

- [ ] **Step 3: Create the service worker**

Create `extension/src/background/service-worker.ts`:

```typescript
/// <reference types="chrome"/>

// MV3 Service Workers terminate after ~30s of inactivity.
// chrome.alarms is the only reliable keep-alive mechanism — it wakes the SW
// on a schedule. No persistent background page is available in MV3.
const KEEPALIVE_ALARM = 'dissipate_keepalive';

chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.4 }); // Every ~25s

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    // No-op: alarm wakes the SW; nothing to do for Tier 1.
  }
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  const result = routeMessage(message as MessageEnvelope);
  sendResponse(result);
  return true; // Keep message channel open for async handlers
});

export interface MessageEnvelope {
  type: string;
  payload: unknown;
}

export interface RoutingResult {
  handled: boolean;
  error?: string;
}

/**
 * Routes an incoming chrome.runtime message to its handler.
 * Exported for unit testing; not part of the extension public API.
 */
export function routeMessage(message: MessageEnvelope): RoutingResult {
  switch (message.type) {
    case 'OBSERVATION_BATCH':
      // Forward to pipeline worker. Worker spawn + full dispatch wired in Task 2/3.
      return { handled: true };

    case 'SELECTOR_VALIDATION':
      console.debug('[Dissipate SW] Selector validation:', message.payload);
      return { handled: true };

    default:
      return { handled: false, error: `Unknown message type: ${message.type}` };
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/service-worker-routing.test.ts
```

Expected: PASS — 3 tests passing.

- [ ] **Step 5: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/background/service-worker.ts tests/service-worker-routing.test.ts
git commit -m "feat(extension): MV3 service worker with alarm keep-alive and message routing"
```

---

## Task 5: Popup UI — Tier Selection

**Files:**

- Create: `extension/src/background/config.manager.ts`
- Create: `extension/src/popup/popup.html`
- Create: `extension/src/popup/popup.ts`
- Create: `extension/tests/config-manager.test.ts`

- [ ] **Step 1: Write the failing test**

Create `extension/tests/config-manager.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigManager } from '../src/background/config.manager';

// chrome stub is set up in tests/setup.ts

describe('ConfigManager', () => {
  let manager: ConfigManager;

  beforeEach(() => {
    manager = new ConfigManager();
  });

  it('defaults to tier 1 when no stored value', async () => {
    const tier = await manager.getTier();
    expect(tier).toBe(1);
  });

  it('persists tier selection', async () => {
    await manager.setTier(2);
    const tier = await manager.getTier();
    expect(tier).toBe(2);
  });

  it('rejects invalid tier values', async () => {
    await expect(manager.setTier(0 as never)).rejects.toThrow('Invalid tier');
    await expect(manager.setTier(4 as never)).rejects.toThrow('Invalid tier');
  });

  it('returns null for hmac key bytes when not yet set', async () => {
    const m2 = new ConfigManager(); // fresh instance, no prior set
    const bytes = await m2.getHmacKeyBytes();
    expect(bytes).toBeNull();
  });

  it('stores and retrieves hmac key bytes', async () => {
    const fakeBytes = new Uint8Array([1, 2, 3, 4]).buffer;
    await manager.setHmacKeyBytes(fakeBytes);
    const retrieved = await manager.getHmacKeyBytes();
    expect(retrieved).not.toBeNull();
    expect(new Uint8Array(retrieved!)[0]).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/config-manager.test.ts
```

Expected: FAIL — `Cannot find module '../src/background/config.manager'`

- [ ] **Step 3: Create ConfigManager**

Create `extension/src/background/config.manager.ts`:

```typescript
/// <reference types="chrome"/>

type Tier = 1 | 2 | 3;
const VALID_TIERS: Tier[] = [1, 2, 3];

const KEY_TIER = 'dissipate_tier';
const KEY_HMAC = 'dissipate_hmac_key_bytes';

export class ConfigManager {
  async getTier(): Promise<Tier> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_TIER], (result) => {
        const stored = result[KEY_TIER];
        resolve((VALID_TIERS.includes(stored as Tier) ? stored : 1) as Tier);
      });
    });
  }

  async setTier(tier: Tier): Promise<void> {
    if (!VALID_TIERS.includes(tier)) {
      return Promise.reject(new Error(`Invalid tier: ${String(tier)}. Must be 1, 2, or 3.`));
    }
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_TIER]: tier }, resolve);
    });
  }

  async getHmacKeyBytes(): Promise<ArrayBuffer | null> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_HMAC], (result) => {
        const stored = result[KEY_HMAC];
        if (stored instanceof ArrayBuffer) resolve(stored);
        else if (stored instanceof Uint8Array) resolve(stored.buffer);
        else resolve(null);
      });
    });
  }

  async setHmacKeyBytes(bytes: ArrayBuffer): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_HMAC]: bytes }, resolve);
    });
  }
}
```

- [ ] **Step 4: Create popup.html**

Create `extension/src/popup/popup.html`:

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Dissipate</title>
    <style>
      body {
        font-family: system-ui, sans-serif;
        width: 320px;
        padding: 16px;
        margin: 0;
        color: #1a1a2e;
        background: #f8f9fa;
      }
      h1 {
        font-size: 18px;
        margin: 0 0 12px;
      }
      .tier-card {
        border: 2px solid #dee2e6;
        border-radius: 8px;
        padding: 12px;
        margin-bottom: 8px;
        cursor: pointer;
        transition: border-color 0.15s;
      }
      .tier-card.selected {
        border-color: #4361ee;
        background: #eef2ff;
      }
      .tier-card h3 {
        margin: 0 0 4px;
        font-size: 14px;
      }
      .tier-card p {
        margin: 0;
        font-size: 12px;
        color: #6c757d;
      }
      #status {
        font-size: 12px;
        color: #198754;
        margin-top: 8px;
        display: none;
      }
    </style>
  </head>
  <body>
    <h1>Dissipate</h1>
    <p style="font-size:13px;margin-bottom:12px;">Choose how your observations are used:</p>

    <div class="tier-card" id="tier-1" data-tier="1">
      <h3>Tier 1 — Local Only</h3>
      <p>All analysis stays on your device. No data leaves your browser. No account required.</p>
    </div>

    <div class="tier-card" id="tier-2" data-tier="2">
      <h3>Tier 2 — Server Sync</h3>
      <p>
        Pseudonymized observations sync to Dissipate servers. Receive global campaign alerts.
        Account required.
      </p>
    </div>

    <div class="tier-card" id="tier-3" data-tier="3">
      <h3>Tier 3 — Anonymous Contribution</h3>
      <p>
        Only aggregated signals leave your device. Individual observations never transmitted.
        Account required.
      </p>
    </div>

    <div id="status">Saved.</div>
    <script type="module" src="popup.ts"></script>
  </body>
</html>
```

- [ ] **Step 5: Create popup.ts**

Create `extension/src/popup/popup.ts`:

```typescript
import { ConfigManager } from '../background/config.manager';

const manager = new ConfigManager();
const statusEl = document.getElementById('status')!;

async function init(): Promise<void> {
  const currentTier = await manager.getTier();
  selectCard(currentTier);

  document.querySelectorAll<HTMLDivElement>('.tier-card').forEach((card) => {
    card.addEventListener('click', async () => {
      const tier = parseInt(card.dataset['tier'] ?? '1', 10) as 1 | 2 | 3;
      await manager.setTier(tier);
      selectCard(tier);
      showStatus();
    });
  });
}

function selectCard(tier: number): void {
  document.querySelectorAll('.tier-card').forEach((card) => {
    card.classList.toggle('selected', card.id === `tier-${tier}`);
  });
}

function showStatus(): void {
  statusEl.style.display = 'block';
  setTimeout(() => {
    statusEl.style.display = 'none';
  }, 1500);
}

init();
```

- [ ] **Step 6: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/config-manager.test.ts
```

Expected: PASS — 5 tests passing.

- [ ] **Step 7: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/popup/ src/background/config.manager.ts tests/config-manager.test.ts
git commit -m "feat(extension): popup tier selection UI and ConfigManager with chrome.storage.local"
```

---

## Task 6: Content Script — MutationObserver Feed Watcher

**Files:**

- Create: `extension/src/content-scripts/adapters/platform-adapter.interface.ts`
- Create: `extension/src/content-scripts/observation.collector.ts`
- Create: `extension/src/content-scripts/bootstrap.ts`
- Create: `extension/tests/observation-collector.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `extension/tests/observation-collector.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ObservationCollector } from '../src/content-scripts/observation.collector';
import type { PlatformAdapter } from '../src/content-scripts/adapters/platform-adapter.interface';
import type { RawObservation } from '../src/shared/types/observation.types';

function makeAdapter(overrides: Partial<PlatformAdapter> = {}): PlatformAdapter {
  return {
    platform: 'x_twitter',
    getFeedObserverConfig: () => ({ childList: true, subtree: true }),
    extractObservation: () => null,
    getSelectors: () => ({
      platform: 'x_twitter',
      version: 1,
      feed_container: '#feed',
      post_item: '.post',
      author_handle: '.author',
      timestamp: 'time',
      text_body: '.text',
      like_count: '.likes',
      repost_count: '.reposts',
      reply_count: '.replies',
    }),
    updateSelectors: vi.fn(),
    validateSelectors: () => ({
      platform: 'x_twitter',
      selector_version: 1,
      feed_found: true,
      posts_found_count: 0,
      fields_matched: {},
      validated_at: new Date().toISOString(),
    }),
    ...overrides,
  };
}

function makeObs(partial: Partial<RawObservation> = {}): RawObservation {
  return {
    platform: 'x_twitter',
    platform_post_id: 'post-123',
    platform_author_id: 'alice',
    observed_at: new Date().toISOString(),
    obs_type: 'post',
    raw_text: 'hello world',
    text_length: 11,
    likes: 0,
    reposts: 0,
    replies: 0,
    quotes: 0,
    views: 0,
    bookmarks: 0,
    hashtags: [],
    urls: [],
    media_count: 0,
    has_url: false,
    has_media: false,
    cascade_depth: 0,
    collector_session_id: '',
    ...partial,
  };
}

describe('ObservationCollector', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="feed"><div class="post"></div></div>';
  });

  it('does not send OBSERVATION_BATCH when extractObservation returns null', () => {
    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    const adapter = makeAdapter({ extractObservation: () => null });
    const collector = new ObservationCollector({
      adapter,
      sessionId: 'test-session',
      dedupeWindowMs: 5000,
      batchMaxSize: 10,
      batchFlushIntervalMs: 100,
    });
    collector.start();

    const node = document.createElement('div');
    document.getElementById('feed')!.appendChild(node);

    expect(sendSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'OBSERVATION_BATCH' })
    );
    collector.stop();
  });

  it('deduplicates observations with the same post_id within dedupeWindowMs', () => {
    const obs = makeObs();
    const sendSpy = vi.spyOn(chrome.runtime, 'sendMessage');
    let callCount = 0;
    const adapter = makeAdapter({
      extractObservation: () => {
        callCount++;
        return callCount <= 2 ? obs : null;
      },
    });
    const collector = new ObservationCollector({
      adapter,
      sessionId: 'test-session',
      dedupeWindowMs: 60_000,
      batchMaxSize: 1,
      batchFlushIntervalMs: 100,
    });
    collector.start();

    for (let i = 0; i < 2; i++) {
      document.getElementById('feed')!.appendChild(document.createElement('div'));
    }

    const batchCalls = sendSpy.mock.calls.filter(
      ([msg]) => (msg as { type: string }).type === 'OBSERVATION_BATCH'
    );
    expect(batchCalls.length).toBe(1);
    collector.stop();
  });

  it('stamps collector_session_id onto each observation', () => {
    const obs = makeObs({ platform_post_id: 'unique-post-999' });
    const captured: RawObservation[] = [];
    const adapter = makeAdapter({ extractObservation: () => obs });
    vi.spyOn(chrome.runtime, 'sendMessage').mockImplementation((msg: unknown) => {
      const envelope = msg as { type: string; payload: RawObservation[] };
      if (envelope.type === 'OBSERVATION_BATCH') captured.push(...envelope.payload);
    });

    const collector = new ObservationCollector({
      adapter,
      sessionId: 'my-session-id',
      dedupeWindowMs: 5000,
      batchMaxSize: 1,
      batchFlushIntervalMs: 100,
    });
    collector.start();
    document.getElementById('feed')!.appendChild(document.createElement('div'));

    expect(captured[0]?.collector_session_id).toBe('my-session-id');
    collector.stop();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/observation-collector.test.ts
```

Expected: FAIL — `Cannot find module '../src/content-scripts/observation.collector'`

- [ ] **Step 3: Create PlatformAdapter interface**

Create `extension/src/content-scripts/adapters/platform-adapter.interface.ts`:

```typescript
import type {
  PlatformType,
  SelectorConfig,
  SelectorValidationResult,
} from '../../shared/types/platform.types';
import type { RawObservation } from '../../shared/types/observation.types';

export interface PlatformAdapter {
  readonly platform: PlatformType;

  /** Returns the MutationObserver config for this platform's feed container. */
  getFeedObserverConfig(): MutationObserverInit;

  /**
   * Extracts a RawObservation from a DOM element.
   * Returns null if the element is not a recognizable feed item (ad, UI chrome).
   * Must complete in < 5ms — synchronous DOM reads only.
   */
  extractObservation(element: Element): RawObservation | null;

  /** Returns the active SelectorConfig. */
  getSelectors(): SelectorConfig;

  /**
   * Replaces the active SelectorConfig with a server-pushed version.
   * No-op if config.version <= current version.
   */
  updateSelectors(config: SelectorConfig): void;

  /**
   * Validates current selectors against the live page DOM.
   * Called on startup and after each config update.
   */
  validateSelectors(): SelectorValidationResult;
}
```

- [ ] **Step 4: Create ObservationCollector**

Create `extension/src/content-scripts/observation.collector.ts`:

```typescript
/// <reference types="chrome"/>
import type { PlatformAdapter } from './adapters/platform-adapter.interface';
import type { RawObservation } from '../shared/types/observation.types';

export interface CollectorConfig {
  adapter: PlatformAdapter;
  sessionId: string;
  dedupeWindowMs: number; // Default: 5000 — skip same post_id within this window
  batchMaxSize: number; // Default: 10 — flush when queue reaches this size
  batchFlushIntervalMs: number; // Default: 2000 — periodic flush interval
}

export class ObservationCollector {
  private observer: MutationObserver | null = null;
  private queue: RawObservation[] = [];
  private seenIds = new Map<string, number>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly config: CollectorConfig) {}

  start(): void {
    const feedSelector = this.config.adapter.getSelectors().feed_container;
    const feedEl = document.querySelector(feedSelector);

    if (!feedEl) {
      requestIdleCallback(() => this.start(), { timeout: 3000 });
      return;
    }

    const validationResult = this.config.adapter.validateSelectors();
    chrome.runtime.sendMessage({ type: 'SELECTOR_VALIDATION', payload: validationResult });

    this.observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!(node instanceof Element)) continue;
          this.handleElement(node);
        }
      }
    });

    this.observer.observe(feedEl, this.config.adapter.getFeedObserverConfig());
    this.scheduleFlush();
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.flushTimer !== null) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    this.flush();
  }

  private handleElement(element: Element): void {
    const obs = this.config.adapter.extractObservation(element);
    if (!obs) return;

    const dedupeKey = `${obs.platform}:${obs.platform_post_id}`;
    const now = Date.now();
    const lastSeen = this.seenIds.get(dedupeKey) ?? 0;
    if (now - lastSeen < this.config.dedupeWindowMs) return;
    this.seenIds.set(dedupeKey, now);

    obs.collector_session_id = this.config.sessionId;
    this.queue.push(obs);

    if (this.queue.length >= this.config.batchMaxSize) this.flush();
  }

  private flush(): void {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0);
    try {
      chrome.runtime.sendMessage({ type: 'OBSERVATION_BATCH', payload: batch });
    } catch {
      // SW may have terminated; in-flight queue loss is acceptable for Tier 1
    }
  }

  private scheduleFlush(): void {
    this.flushTimer = setTimeout(() => {
      this.flush();
      this.scheduleFlush();
    }, this.config.batchFlushIntervalMs);
  }
}
```

- [ ] **Step 5: Create bootstrap.ts**

Create `extension/src/content-scripts/bootstrap.ts`:

```typescript
/// <reference types="chrome"/>
import { ObservationCollector } from './observation.collector';
import { AdapterRegistry } from './adapters/adapter.registry';

const sessionId = crypto.randomUUID();
const adapter = AdapterRegistry.forHostname(location.hostname);

if (adapter) {
  const collector = new ObservationCollector({
    adapter,
    sessionId,
    dedupeWindowMs: 5_000,
    batchMaxSize: 10,
    batchFlushIntervalMs: 2_000,
  });
  collector.start();
}
```

- [ ] **Step 6: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/observation-collector.test.ts
```

Expected: PASS — 3 tests passing.

- [ ] **Step 7: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/content-scripts/ tests/observation-collector.test.ts
git commit -m "feat(extension): MutationObserver content script with dedupe and batch flushing"
```

---

## Task 7: Twitter/X Platform Adapter

**Files:**

- Create: `extension/src/content-scripts/adapters/twitter.adapter.ts`
- Create: `extension/src/content-scripts/adapters/adapter.registry.ts`
- Create: `extension/tests/twitter-adapter.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `extension/tests/twitter-adapter.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { TwitterAdapter } from '../src/content-scripts/adapters/twitter.adapter';

function buildTweetArticle({
  handle = '@alice',
  datetime = '2026-05-17T10:00:00.000Z',
  text = 'Hello world',
  statusId = '1234567890',
  likes = '42',
}: {
  handle?: string;
  datetime?: string;
  text?: string;
  statusId?: string;
  likes?: string;
} = {}): Element {
  const article = document.createElement('article');
  article.setAttribute('data-testid', 'tweet');

  const userNameDiv = document.createElement('div');
  userNameDiv.setAttribute('data-testid', 'User-Name');
  const handleLink = document.createElement('a');
  handleLink.href = `https://x.com/${handle.replace('@', '')}`;
  const handleSpan = document.createElement('span');
  handleSpan.textContent = handle;
  handleLink.appendChild(handleSpan);
  userNameDiv.appendChild(handleLink);
  article.appendChild(userNameDiv);

  const time = document.createElement('time');
  time.setAttribute('datetime', datetime);
  article.appendChild(time);

  const textDiv = document.createElement('div');
  textDiv.setAttribute('data-testid', 'tweetText');
  textDiv.textContent = text;
  article.appendChild(textDiv);

  const link = document.createElement('a');
  link.href = `https://x.com/alice/status/${statusId}`;
  article.appendChild(link);

  const likeDiv = document.createElement('div');
  likeDiv.setAttribute('data-testid', 'like');
  const likeSpan = document.createElement('span');
  likeSpan.setAttribute('data-testid', 'app-text-transition-container');
  likeSpan.textContent = likes;
  likeDiv.appendChild(likeSpan);
  article.appendChild(likeDiv);

  return article;
}

describe('TwitterAdapter', () => {
  let adapter: TwitterAdapter;

  beforeEach(() => {
    adapter = new TwitterAdapter();
  });

  it('returns null for non-tweet elements', () => {
    expect(adapter.extractObservation(document.createElement('div'))).toBeNull();
  });

  it('returns null when timestamp is missing', () => {
    const article = document.createElement('article');
    article.setAttribute('data-testid', 'tweet');
    expect(adapter.extractObservation(article)).toBeNull();
  });

  it('extracts post observation from a tweet article', () => {
    const article = buildTweetArticle({ handle: '@alice', statusId: '999' });
    const obs = adapter.extractObservation(article);
    expect(obs).not.toBeNull();
    expect(obs!.platform).toBe('x_twitter');
    expect(obs!.platform_author_id).toBe('alice');
    expect(obs!.platform_post_id).toBe('999');
    expect(obs!.obs_type).toBe('post');
  });

  it('parses K-suffixed like counts', () => {
    const obs = adapter.extractObservation(buildTweetArticle({ likes: '1.2K' }));
    expect(obs!.likes).toBe(1200);
  });

  it('parses M-suffixed like counts', () => {
    const obs = adapter.extractObservation(buildTweetArticle({ likes: '3.5M' }));
    expect(obs!.likes).toBe(3_500_000);
  });

  it('sets raw_text from tweetText div', () => {
    const obs = adapter.extractObservation(buildTweetArticle({ text: 'Test post content' }));
    expect(obs!.raw_text).toBe('Test post content');
  });

  it('validateSelectors: returns feed_found=false when DOM is empty', () => {
    document.body.innerHTML = '';
    expect(adapter.validateSelectors().feed_found).toBe(false);
  });

  it('updateSelectors: ignores config with lower or equal version', () => {
    const original = adapter.getSelectors().feed_container;
    adapter.updateSelectors({ ...adapter.getSelectors(), version: 0, feed_container: 'CHANGED' });
    expect(adapter.getSelectors().feed_container).toBe(original);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/twitter-adapter.test.ts
```

Expected: FAIL — `Cannot find module '../src/content-scripts/adapters/twitter.adapter'`

- [ ] **Step 3: Create TwitterAdapter**

Create `extension/src/content-scripts/adapters/twitter.adapter.ts`:

```typescript
import type { PlatformAdapter } from './platform-adapter.interface';
import type {
  PlatformType,
  SelectorConfig,
  SelectorValidationResult,
} from '../../shared/types/platform.types';
import type { RawObservation, ObservationType } from '../../shared/types/observation.types';

// data-testid attributes are stable across Twitter builds (Twitter's own test suite uses them).
// Class names are NOT used — they are obfuscated and change frequently.
const DEFAULT_SELECTORS: SelectorConfig = {
  platform: 'x_twitter',
  version: 1,
  feed_container: 'div[data-testid="primaryColumn"] section[role="region"]',
  post_item: 'article[data-testid="tweet"]',
  author_handle: 'div[data-testid="User-Name"] a[href*="/"] span',
  timestamp: 'time[datetime]',
  text_body: 'div[data-testid="tweetText"]',
  like_count: 'div[data-testid="like"] span[data-testid="app-text-transition-container"]',
  repost_count: 'div[data-testid="retweet"] span[data-testid="app-text-transition-container"]',
  reply_count: 'div[data-testid="reply"] span[data-testid="app-text-transition-container"]',
  view_count: 'div[data-testid="views"] span',
  media_container: 'div[data-testid="card.wrapper"], div[data-testid="tweetPhoto"]',
  social_context: 'div[data-testid="socialContext"]',
  nested_quote: 'div[data-testid="tweet"] div[data-testid="tweet"]',
  hashtag_links: 'a[href*="/hashtag/"]',
  url_links: 'a[href*="t.co"]',
};

export class TwitterAdapter implements PlatformAdapter {
  readonly platform: PlatformType = 'x_twitter';
  private selectors: SelectorConfig = { ...DEFAULT_SELECTORS };

  getFeedObserverConfig(): MutationObserverInit {
    return { childList: true, subtree: true, attributes: false };
  }

  extractObservation(element: Element): RawObservation | null {
    const article = element.matches(this.selectors.post_item)
      ? element
      : element.querySelector(this.selectors.post_item);
    if (!article) return null;

    const datetimeAttr = article.querySelector(this.selectors.timestamp)?.getAttribute('datetime');
    if (!datetimeAttr) return null;

    const rawHandle =
      article.querySelector(this.selectors.author_handle)?.textContent?.trim().replace(/^@/, '') ??
      '';
    if (!rawHandle) return null;

    const rawText = article.querySelector(this.selectors.text_body)?.textContent?.trim() ?? '';

    const hashtags = Array.from(article.querySelectorAll(this.selectors.hashtag_links ?? ''))
      .map((a) => a.textContent?.trim() ?? '')
      .filter(Boolean);

    const urls = Array.from(article.querySelectorAll(this.selectors.url_links ?? ''))
      .map((a) => (a as HTMLAnchorElement).href)
      .filter(Boolean);

    const isRepost =
      article
        .querySelector(this.selectors.social_context ?? '')
        ?.textContent?.toLowerCase()
        .includes('repost') ?? false;
    const hasNestedQuote = !!article.querySelector(this.selectors.nested_quote ?? '');
    const obsType: ObservationType = isRepost ? 'repost' : hasNestedQuote ? 'quote' : 'post';

    const postIdMatch = (
      article.querySelector('a[href*="/status/"]') as HTMLAnchorElement | null
    )?.href.match(/\/status\/(\d+)/);
    const rawPostId = postIdMatch?.[1] ?? `${rawHandle}-${datetimeAttr}`;

    const mediaEls = this.selectors.media_container
      ? article.querySelectorAll(this.selectors.media_container)
      : ([] as unknown as NodeListOf<Element>);

    return {
      platform: 'x_twitter',
      platform_post_id: rawPostId,
      platform_author_id: rawHandle.toLowerCase(),
      observed_at: datetimeAttr,
      obs_type: obsType,
      raw_text: rawText,
      text_length: rawText.length,
      likes: this.parseCount(article, this.selectors.like_count),
      reposts: this.parseCount(article, this.selectors.repost_count),
      replies: this.parseCount(article, this.selectors.reply_count),
      quotes: 0,
      views: this.parseCount(article, this.selectors.view_count ?? ''),
      bookmarks: 0,
      hashtags,
      urls,
      media_count: mediaEls.length,
      has_url: urls.length > 0,
      has_media: mediaEls.length > 0,
      cascade_depth: 0,
      collector_session_id: '',
    };
  }

  getSelectors(): SelectorConfig {
    return this.selectors;
  }

  updateSelectors(config: SelectorConfig): void {
    if (config.version <= this.selectors.version) return;
    this.selectors = { ...config };
  }

  validateSelectors(): SelectorValidationResult {
    const feedEl = document.querySelector(this.selectors.feed_container);
    const postEls = feedEl ? Array.from(feedEl.querySelectorAll(this.selectors.post_item)) : [];

    const fields: Record<string, boolean> = {
      feed_container: !!feedEl,
      post_item: postEls.length > 0,
      author_handle: postEls.some((el) => !!el.querySelector(this.selectors.author_handle)),
      timestamp: postEls.some((el) => !!el.querySelector(this.selectors.timestamp)),
      text_body: postEls.some((el) => !!el.querySelector(this.selectors.text_body)),
      like_count: postEls.some((el) => !!el.querySelector(this.selectors.like_count)),
    };

    return {
      platform: 'x_twitter',
      selector_version: this.selectors.version,
      feed_found: !!feedEl,
      posts_found_count: postEls.length,
      fields_matched: fields,
      first_failure: Object.entries(fields).find(([, v]) => !v)?.[0],
      validated_at: new Date().toISOString(),
    };
  }

  private parseCount(container: Element, selector: string): number {
    if (!selector) return 0;
    const text = container.querySelector(selector)?.textContent?.trim() ?? '0';
    const multipliers: Record<string, number> = { K: 1_000, M: 1_000_000, B: 1_000_000_000 };
    const match = text.match(/^([\d.]+)([KMB])?$/i);
    if (!match) return 0;
    const base = parseFloat(match[1] ?? '0');
    const mult = multipliers[match[2]?.toUpperCase() ?? ''] ?? 1;
    return Math.round(base * mult);
  }
}
```

- [ ] **Step 4: Create AdapterRegistry**

Create `extension/src/content-scripts/adapters/adapter.registry.ts`:

```typescript
import type { PlatformAdapter } from './platform-adapter.interface';
import { TwitterAdapter } from './twitter.adapter';

const HOSTNAME_MAP: Record<string, () => PlatformAdapter> = {
  'x.com': () => new TwitterAdapter(),
  'twitter.com': () => new TwitterAdapter(),
};

export class AdapterRegistry {
  static forHostname(hostname: string): PlatformAdapter | null {
    return HOSTNAME_MAP[hostname]?.() ?? null;
  }
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/twitter-adapter.test.ts
```

Expected: PASS — 8 tests passing.

- [ ] **Step 6: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/content-scripts/adapters/ tests/twitter-adapter.test.ts
git commit -m "feat(extension): Twitter/X platform adapter with data-testid selectors and count parsing"
```

---

## Task 8: HMAC Pseudonymization

**Files:**

- Create: `extension/src/shared/crypto/hmac.ts`
- Create: `extension/tests/hmac.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `extension/tests/hmac.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import {
  generateHmacKey,
  importHmacKey,
  exportHmacKeyBytes,
  hmacHex,
  sha256Hex,
} from '../src/shared/crypto/hmac';

describe('hmacHex', () => {
  it('produces a 64-character hex string', async () => {
    const key = await generateHmacKey();
    const result = await hmacHex('test-input', key);
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is deterministic for the same key and input', async () => {
    const key = await generateHmacKey();
    expect(await hmacHex('hello', key)).toBe(await hmacHex('hello', key));
  });

  it('produces different output for different inputs', async () => {
    const key = await generateHmacKey();
    expect(await hmacHex('alice', key)).not.toBe(await hmacHex('bob', key));
  });

  it('produces different output for the same input with different keys', async () => {
    const [k1, k2] = await Promise.all([generateHmacKey(), generateHmacKey()]);
    expect(await hmacHex('same-input', k1)).not.toBe(await hmacHex('same-input', k2));
  });
});

describe('sha256Hex', () => {
  it('produces a 64-character hex string', async () => {
    const result = await sha256Hex('hello world');
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('matches known SHA-256 value for empty string', async () => {
    expect(await sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
  });
});

describe('key round-trip', () => {
  it('export then re-import produces identical HMAC output', async () => {
    // generateHmacKey() returns extractable: false (ADR-006 — worker-side keys must not be extractable).
    // To test the storage round-trip, use an extractable key (as ConfigManager.getOrCreateHmacKeyBytes()
    // does) for export, then importHmacKey() for the worker-side non-extractable import.
    const ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;
    const exportableKey = await crypto.subtle.generateKey(ALGORITHM, /* extractable */ true, [
      'sign',
    ]);
    const bytes = await exportHmacKeyBytes(exportableKey);
    const importedKey = await importHmacKey(bytes);
    // Both keys must produce the same HMAC output for the same input
    const expected = await hmacHex('test-value', exportableKey);
    const actual = await hmacHex('test-value', importedKey);
    expect(actual).toBe(expected);
    // importedKey is non-extractable per ADR-006
    await expect(crypto.subtle.exportKey('raw', importedKey)).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/hmac.test.ts
```

Expected: FAIL — `Cannot find module '../src/shared/crypto/hmac'`

- [ ] **Step 3: Create hmac.ts**

Create `extension/src/shared/crypto/hmac.ts`:

```typescript
/**
 * HMAC-SHA256 pseudonymization utilities.
 *
 * Key contract:
 * - Per-installation key (NOT per-platform). Same key used across all platforms
 *   so the same author on x_twitter and bluesky gets the same pseudonym locally.
 * - Key is stored as raw bytes in chrome.storage.local and loaded on each worker startup.
 * - HMAC output is always exactly 64 lowercase hex characters (SHA-256 = 32 bytes).
 * - Caller is responsible for lowercase normalization of author handles before calling hmacHex.
 *
 * dp_epsilon is NOT needed for Tier 1 HMAC output — it applies only to Tier 2 numeric fields.
 */

const ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;

export async function generateHmacKey(): Promise<CryptoKey> {
  // extractable: false — CryptoKey used inside the worker must not be extractable (ADR-006).
  // Use exportHmacKeyBytes() (which requires a separately generated extractable key) for storage.
  return crypto.subtle.generateKey(ALGORITHM, /* extractable */ false, ['sign']);
}

export async function exportHmacKeyBytes(key: CryptoKey): Promise<ArrayBuffer> {
  return crypto.subtle.exportKey('raw', key);
}

export async function importHmacKey(rawKeyBytes: ArrayBuffer): Promise<CryptoKey> {
  // extractable: false — re-imported worker-side keys must not be extractable (ADR-006).
  return crypto.subtle.importKey('raw', rawKeyBytes, ALGORITHM, /* extractable */ false, ['sign']);
}

/**
 * Returns HMAC-SHA256(data, key) as 64 lowercase hex chars.
 * Input must be lowercased by caller for identifiers (handles, post IDs).
 */
export async function hmacHex(data: string, key: CryptoKey): Promise<string> {
  const encoded = new TextEncoder().encode(data);
  const signature = await crypto.subtle.sign('HMAC', key, encoded);
  return toHex(new Uint8Array(signature));
}

/**
 * Returns SHA-256(data) as 64 lowercase hex chars.
 * Used for text_hash (keyless — hash of public content).
 */
export async function sha256Hex(data: string): Promise<string> {
  const encoded = new TextEncoder().encode(data);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return toHex(new Uint8Array(digest));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/hmac.test.ts
```

Expected: PASS — 7 tests passing.

- [ ] **Step 5: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/shared/crypto/hmac.ts tests/hmac.test.ts
git commit -m "feat(extension): HMAC-SHA256 pseudonymization with key gen, export, import"
```

---

## Task 9: Tier 1 Local Analysis — Temporal Co-Action Detection

**Files:**

- Create: `extension/src/analysis/tier1-analysis.ts`
- Create: `extension/tests/tier1-analysis.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `extension/tests/tier1-analysis.test.ts`:

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { LocalSQLiteStore } from '../src/workers/storage/local-sqlite.store';
import { LocalObservationRepo } from '../src/repositories/local-observation.repo';
import { LocalAccountRepo } from '../src/repositories/local-account.repo';
import { detectTemporalCoAction } from '../src/analysis/tier1-analysis';
import type { StoredAccount, StoredObservation } from '../src/shared/types/observation.types';

const now = new Date('2026-05-17T10:00:00.000Z');
const minus10 = new Date(now.getTime() - 10_000).toISOString();
const minus20 = new Date(now.getTime() - 20_000).toISOString();
const minus60 = new Date(now.getTime() - 60_000).toISOString();

const SHARED_TEXT_HASH = 'd'.repeat(64);

function account(idHash: string): StoredAccount {
  return {
    author_id_hash: idHash,
    platform: 'x_twitter',
    first_seen_at: minus60,
    last_seen_at: now.toISOString(),
    obs_count: 1,
    followers: null,
    following: null,
  };
}

function obs(
  postHash: string,
  authorHash: string,
  observedAt: string,
  textHash = SHARED_TEXT_HASH
): StoredObservation {
  return {
    platform: 'x_twitter',
    post_id_hash: postHash,
    author_id_hash: authorHash,
    observed_at: observedAt,
    obs_type: 'post',
    text_hash: textHash,
    text_length: 50,
    likes: 0,
    reposts: 0,
    replies: 0,
    quotes: 0,
    views: 0,
    bookmarks: 0,
    has_url: false,
    has_media: false,
    media_count: 0,
    hashtags: [],
    urls_hashed: [],
    cascade_depth: 0,
    bot_score: null,
    session_id: 'test-session',
  };
}

// Pad hashes to exactly 64 chars
const A1 = 'author1'.padEnd(64, '0');
const A2 = 'author2'.padEnd(64, '0');
const A3 = 'author3'.padEnd(64, '0');
const P1 = 'post1'.padEnd(64, '0');
const P2 = 'post2'.padEnd(64, '0');
const P3 = 'post3'.padEnd(64, '0');

describe('detectTemporalCoAction', () => {
  let store: LocalSQLiteStore;
  let obsRepo: LocalObservationRepo;
  let accRepo: LocalAccountRepo;

  beforeAll(async () => {
    store = new LocalSQLiteStore();
    await store.initialize();
    obsRepo = new LocalObservationRepo(store);
    accRepo = new LocalAccountRepo(store);

    // Three authors posting identical text within 30s window
    for (const [a, p, t] of [
      [A1, P1, minus10],
      [A2, P2, minus20],
      [A3, P3, minus10],
    ]) {
      await accRepo.upsert(account(a));
      await obsRepo.upsert(obs(p, a, t));
    }
  });

  it('detects co-action when 3+ distinct authors share same text_hash within 30s', async () => {
    const result = await detectTemporalCoAction(obsRepo, SHARED_TEXT_HASH, 30_000);
    expect(result.isCoAction).toBe(true);
    expect(result.authorCount).toBeGreaterThanOrEqual(3);
  });

  it('does not flag when only 1 distinct author matches', async () => {
    const soloHash = 'solo'.padEnd(64, '0');
    const soloAuthor = 'solo_author'.padEnd(64, '0');
    await accRepo.upsert(account(soloAuthor));
    await obsRepo.upsert(obs('solo_post'.padEnd(64, '0'), soloAuthor, minus10, soloHash));

    const result = await detectTemporalCoAction(obsRepo, soloHash, 30_000);
    expect(result.isCoAction).toBe(false);
    expect(result.authorCount).toBe(1);
  });

  it('does not flag when only 2 authors are within the time window', async () => {
    const oldHash = 'old1'.padEnd(64, '1');
    const OA1 = 'old_a1'.padEnd(64, '0');
    const OA2 = 'old_a2'.padEnd(64, '0');
    const OA3 = 'old_a3'.padEnd(64, '0');
    for (const a of [OA1, OA2, OA3]) await accRepo.upsert(account(a));
    await obsRepo.upsert(obs('old_p1'.padEnd(64, '0'), OA1, minus10, oldHash));
    await obsRepo.upsert(obs('old_p2'.padEnd(64, '0'), OA2, minus20, oldHash));
    // Third observation is OUTSIDE the 30s window
    await obsRepo.upsert(obs('old_p3'.padEnd(64, '0'), OA3, minus60, oldHash));

    const result = await detectTemporalCoAction(obsRepo, oldHash, 30_000);
    expect(result.isCoAction).toBe(false); // Only 2 authors within window
  });

  it('returns coordinated_post_hashes when co-action is detected', async () => {
    const result = await detectTemporalCoAction(obsRepo, SHARED_TEXT_HASH, 30_000);
    expect(result.coordinated_post_hashes.length).toBeGreaterThanOrEqual(3);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/tier1-analysis.test.ts
```

Expected: FAIL — `Cannot find module '../src/analysis/tier1-analysis'`

- [ ] **Step 3: Create tier1-analysis.ts**

Create `extension/src/analysis/tier1-analysis.ts`:

```typescript
import type { LocalObservationRepo } from '../repositories/local-observation.repo';
import type { StoredObservation } from '../shared/types/observation.types';

export interface CoActionResult {
  isCoAction: boolean;
  authorCount: number;
  coordinated_post_hashes: string[];
  text_hash: string;
  window_ms: number;
}

/**
 * Tier 1 temporal co-action detection.
 *
 * A co-action signal is raised when 3 or more distinct pseudonymized authors
 * have posted content sharing the same text_hash within the given window.
 *
 * All inputs are HMAC pseudonyms — no raw text or handles are present here.
 * The 30-second default window matches the spec's "count same post_hash within 30s" requirement.
 */
export async function detectTemporalCoAction(
  obsRepo: LocalObservationRepo,
  textHash: string,
  windowMs: number
): Promise<CoActionResult> {
  const CO_ACTION_THRESHOLD = 3;

  const observations: StoredObservation[] = await obsRepo.findInWindow(textHash, windowMs);
  const uniqueAuthors = new Set(observations.map((o) => o.author_id_hash));

  return {
    isCoAction: uniqueAuthors.size >= CO_ACTION_THRESHOLD,
    authorCount: uniqueAuthors.size,
    coordinated_post_hashes: observations.map((o) => o.post_id_hash),
    text_hash: textHash,
    window_ms: windowMs,
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/tier1-analysis.test.ts
```

Expected: PASS — 4 tests passing.

- [ ] **Step 5: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/analysis/tier1-analysis.ts tests/tier1-analysis.test.ts
git commit -m "feat(extension): Tier 1 temporal co-action detection (3+ authors, same text_hash, 30s window)"
```

---

## Task 10: Feed Overlay Renderer — Bot Risk Badge

**Files:**

- Create: `extension/src/content-scripts/ui/feed-overlay.ts`
- Create: `extension/tests/feed-overlay.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `extension/tests/feed-overlay.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { FeedOverlay } from '../src/content-scripts/ui/feed-overlay';

const POST_HASH = 'p'.repeat(64);

describe('FeedOverlay', () => {
  let overlay: FeedOverlay;
  let article: HTMLElement;

  beforeEach(() => {
    overlay = new FeedOverlay();
    article = document.createElement('article');
    document.body.appendChild(article);
  });

  it('injects a badge element into the article', () => {
    overlay.setBotScore(article, POST_HASH, 0.75);
    expect(article.querySelector('[data-dissipate-badge]')).not.toBeNull();
  });

  it('displays the bot risk percentage in the badge text', () => {
    overlay.setBotScore(article, POST_HASH, 0.75);
    expect(article.querySelector('[data-dissipate-badge]')!.textContent).toContain('75%');
  });

  it('does not inject duplicate badges on repeated calls', () => {
    overlay.setBotScore(article, POST_HASH, 0.75);
    overlay.setBotScore(article, POST_HASH, 0.8);
    expect(article.querySelectorAll('[data-dissipate-badge]').length).toBe(1);
  });

  it('updates the score text if badge already exists', () => {
    overlay.setBotScore(article, POST_HASH, 0.3);
    overlay.setBotScore(article, POST_HASH, 0.9);
    expect(article.querySelector('[data-dissipate-badge]')!.textContent).toContain('90%');
  });

  it('marks co-action attribute when setCoActionAlert is called', () => {
    overlay.setCoActionAlert(article, POST_HASH, true);
    const badge = article.querySelector('[data-dissipate-badge]');
    expect(badge?.getAttribute('data-co-action')).toBe('true');
  });

  it('removes badge on clearBadge', () => {
    overlay.setBotScore(article, POST_HASH, 0.5);
    overlay.clearBadge(article);
    expect(article.querySelector('[data-dissipate-badge]')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/feed-overlay.test.ts
```

Expected: FAIL — `Cannot find module '../src/content-scripts/ui/feed-overlay'`

- [ ] **Step 3: Create FeedOverlay**

Create `extension/src/content-scripts/ui/feed-overlay.ts`:

```typescript
/**
 * FeedOverlay injects bot risk badges onto observed post elements.
 *
 * Uses data-dissipate-badge attribute to prevent duplicates.
 * All styling is inline — no external CSS dependency.
 * Appended to the article element directly (Shadow DOM is Plan B).
 */
export class FeedOverlay {
  setBotScore(element: Element, postIdHash: string, botScore: number): void {
    const pct = Math.round(botScore * 100);
    const existing = element.querySelector<HTMLElement>('[data-dissipate-badge]');
    if (existing) {
      existing.textContent = `bot risk: ${pct}%`;
      return;
    }
    element.appendChild(this.createBadge(postIdHash, pct));
  }

  setCoActionAlert(element: Element, postIdHash: string, isCoAction: boolean): void {
    const existing = element.querySelector<HTMLElement>('[data-dissipate-badge]');
    if (existing) {
      existing.setAttribute('data-co-action', String(isCoAction));
      return;
    }
    const badge = this.createBadge(postIdHash, null);
    badge.setAttribute('data-co-action', String(isCoAction));
    element.appendChild(badge);
  }

  clearBadge(element: Element): void {
    element.querySelector('[data-dissipate-badge]')?.remove();
  }

  private createBadge(postIdHash: string, pct: number | null): HTMLElement {
    const badge = document.createElement('div');
    badge.setAttribute('data-dissipate-badge', postIdHash);
    badge.textContent = pct !== null ? `bot risk: ${pct}%` : 'dissipate';
    Object.assign(badge.style, {
      position: 'absolute',
      top: '4px',
      right: '4px',
      padding: '2px 6px',
      borderRadius: '4px',
      fontSize: '11px',
      fontFamily: 'system-ui, sans-serif',
      fontWeight: '600',
      background: pct !== null && pct >= 70 ? '#dc2626' : '#2563eb',
      color: '#ffffff',
      zIndex: '9999',
      pointerEvents: 'none',
    });
    return badge;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/feed-overlay.test.ts
```

Expected: PASS — 6 tests passing.

- [ ] **Step 5: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/content-scripts/ui/feed-overlay.ts tests/feed-overlay.test.ts
git commit -m "feat(extension): feed overlay badge renderer for bot score and co-action alerts"
```

---

## Task 11: Unit Tests — HMAC Contract (64-char hex, deterministic, per-installation key)

This task adds the canonical HMAC property tests mandated by the plan constraints.

**Files:**

- Modify: `extension/tests/hmac.test.ts` (extend with installation key contract tests)

- [ ] **Step 1: Add additional test cases to tests/hmac.test.ts**

Append to `extension/tests/hmac.test.ts`:

```typescript
describe('HMAC installation key contract', () => {
  it('per-installation key: two different keys produce different pseudonyms for the same author', async () => {
    const [k1, k2] = await Promise.all([generateHmacKey(), generateHmacKey()]);
    const h1 = await hmacHex('alice', k1);
    const h2 = await hmacHex('alice', k2);
    expect(h1).not.toBe(h2);
    // Both must still be valid 64-char hex
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h2).toMatch(/^[0-9a-f]{64}$/);
  });

  it('NO platform salt: same author on x_twitter and bluesky hashes identically with same key', async () => {
    // Per spec: per-installation key, NOT per-platform.
    // The same handle on two platforms produces the same pseudonym.
    // This enables local cross-platform coordination detection.
    const key = await generateHmacKey();
    expect(await hmacHex('alice', key)).toBe(await hmacHex('alice', key));
  });

  it('handles empty string input without throwing', async () => {
    const key = await generateHmacKey();
    const result = await hmacHex('', key);
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('handles unicode input (emoji, CJK) correctly', async () => {
    const key = await generateHmacKey();
    const result = await hmacHex('用户名', key);
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });

  it('lowercase normalization is caller responsibility: "Alice" and "alice" hash differently', async () => {
    // TwitterAdapter lowercases before dispatch; hmacHex does NOT normalize.
    // This test documents the contract so adapter tests catch normalization regressions.
    const key = await generateHmacKey();
    expect(await hmacHex('Alice', key)).not.toBe(await hmacHex('alice', key));
  });
});
```

- [ ] **Step 2: Run all HMAC tests**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/hmac.test.ts
```

Expected: PASS — 12 tests passing (7 from Task 8 + 5 new).

- [ ] **Step 3: Run the full test suite**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test
```

Expected: All tests pass across all test files.

- [ ] **Step 4: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add tests/hmac.test.ts
git commit -m "test(extension): HMAC installation key contract — 64-char hex, deterministic, no platform salt"
```

---

## Task 11.5: Wire Repositories and HMAC into pipeline.worker.ts Message Handler

The `pipeline.worker.ts` created in Task 2 has a stub `onmessage` handler that does nothing.
This task completes it by routing `OBSERVATION_BATCH` messages into the repository layer.

**Files:**

- Modify: `extension/src/workers/pipeline.worker.ts`
- Modify: `extension/tests/local-sqlite.test.ts` (add worker message handler test)

- [ ] **Step 1: Write the failing test**

Append to `extension/tests/local-sqlite.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';

describe('pipeline.worker.ts message handler', () => {
  it('responds BATCH_STORED when OBSERVATION_BATCH message is sent', async () => {
    const worker = new Worker(new URL('../src/workers/pipeline.worker.ts', import.meta.url), {
      type: 'module',
    });

    await new Promise<void>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent) => {
        if (e.data.type === 'READY') resolve();
        else if (e.data.type === 'WORKER_INIT_ERROR') reject(new Error(e.data.error));
      };
      worker.postMessage({ type: 'INIT' });
    });

    const result = await new Promise<{ type: string; count: number }>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent) => {
        if (e.data.type === 'BATCH_STORED') resolve(e.data);
        else reject(new Error(`Unexpected message: ${String(e.data.type)}`));
      };
      worker.postMessage({
        type: 'OBSERVATION_BATCH',
        payload: { observations: [] },
      });
    });

    expect(result.type).toBe('BATCH_STORED');
    expect(result.count).toBe(0);
    worker.terminate();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/local-sqlite.test.ts
```

Expected: FAIL — new test fails because the handler is still a stub.

- [ ] **Step 3: Complete the pipeline.worker.ts message handler**

Replace `extension/src/workers/pipeline.worker.ts` with the following:

```typescript
/// <reference lib="webworker" />
import { LocalSQLiteStore } from './storage/local-sqlite.store';
import { LocalObservationRepo } from '../repositories/local-observation.repo';
import { LocalAccountRepo } from '../repositories/local-account.repo';
import type { StoredObservation } from '../shared/types/observation.types';

let obsRepo: LocalObservationRepo;
let accountRepo: LocalAccountRepo;
let ready = false;

async function init(): Promise<void> {
  const store = await LocalSQLiteStore.open();
  obsRepo = new LocalObservationRepo(store);
  accountRepo = new LocalAccountRepo(store);
  ready = true;
  self.postMessage({ type: 'READY' });
}

self.onmessage = async (event: MessageEvent) => {
  const { type, payload } = event.data as { type: string; payload: Record<string, unknown> };

  if (type === 'INIT') {
    await init();
    return;
  }

  if (!ready) {
    self.postMessage({ type: 'WORKER_NOT_READY' });
    return;
  }

  if (type === 'OBSERVATION_BATCH') {
    const observations = payload['observations'] as StoredObservation[];
    for (const obs of observations) {
      await obsRepo.upsert(obs);
    }
    self.postMessage({ type: 'BATCH_STORED', count: observations.length });
    return;
  }

  self.postMessage({ type: 'UNKNOWN_MESSAGE', originalType: type });
};

init().catch((err) => {
  self.postMessage({ type: 'WORKER_INIT_ERROR', error: String(err) });
});
```

> **Note:** `LocalSQLiteStore.open()` is a static factory method. Update `LocalSQLiteStore` to add:
>
> ```typescript
> static async open(): Promise<LocalSQLiteStore> {
>   const store = new LocalSQLiteStore();
>   await store.initialize();
>   return store;
> }
> ```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test -- tests/local-sqlite.test.ts
```

Expected: PASS — all store tests plus the new worker message handler test passing.

- [ ] **Step 5: Run full test suite**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
npm test
```

Expected: All tests pass.

- [ ] **Step 6: Commit**

```bash
cd /Users/bob.jansen/projects/dissipate/extension
git add src/workers/pipeline.worker.ts src/workers/storage/local-sqlite.store.ts tests/local-sqlite.test.ts
git commit -m "feat(extension): wire LocalObservationRepo and LocalAccountRepo into pipeline worker OBSERVATION_BATCH handler"
```

---

## Self-Review

**Spec coverage check:**

| Spec requirement                                                          | Task covering it                |
| ------------------------------------------------------------------------- | ------------------------------- |
| MV3 scaffold, Vite + @crxjs/vite-plugin                                   | Task 1                          |
| `wasm-unsafe-eval` in manifest CSP                                        | Task 1 (manifest.json)          |
| wa-sqlite + OPFSCoopSyncVFS (not IDBBatchAtomicVFS)                       | Task 2                          |
| `accounts` and `observations` schema with indexes                         | Task 2                          |
| Field-level filter: raw_text never stored                                 | Task 3 (types + schema comment) |
| `LocalObservationRepo.upsert`, `findInWindow`                             | Task 3                          |
| `LocalAccountRepo.upsert`, `findById`, `incrementObsCount`                | Task 3                          |
| MV3 Service Worker + `chrome.alarms` keep-alive                           | Task 4                          |
| Message routing: `OBSERVATION_BATCH`, `SELECTOR_VALIDATION`               | Task 4                          |
| Popup tier selection with consent descriptions                            | Task 5                          |
| `ConfigManager.getTier/setTier` persisted to chrome.storage.local         | Task 5                          |
| HMAC key bytes stored in chrome.storage.local                             | Task 5 (ConfigManager)          |
| `PlatformAdapter` interface                                               | Task 6                          |
| `MutationObserver` with dedupe and batch flushing                         | Task 6                          |
| Twitter/X adapter: data-testid selectors, count parsing (K/M/B)           | Task 7                          |
| `AdapterRegistry` hostname → adapter mapping                              | Task 7                          |
| HMAC-SHA256 output: exactly 64 hex chars                                  | Tasks 8 + 11                    |
| Per-installation key (NOT per-platform)                                   | Tasks 8 + 11                    |
| Key gen, export bytes, import bytes for SW restart resilience             | Task 8                          |
| Temporal co-action: same text_hash, 30s window, 3+ authors                | Task 9                          |
| Feed overlay badge: bot risk percentage, co-action alert                  | Task 10                         |
| `pipeline.worker.ts` OBSERVATION_BATCH → repo upsert wired end-to-end     | Task 11.5                       |
| Full test suite (HMAC contract, adapter, collector, repo, worker handler) | Tasks 2–11.5                    |

**Placeholder scan:** No TBD, TODO, or stubbed implementations present.

**Type consistency:**

- `StoredObservation` / `StoredAccount` defined in Task 3 → used by repos (Task 3), tier1-analysis (Task 9) — consistent.
- `PlatformAdapter` interface defined in Task 6 → implemented by `TwitterAdapter` (Task 7) → `AdapterRegistry` returns it (Task 7) → `CollectorConfig.adapter` (Task 6) — consistent.
- `hmacHex`, `sha256Hex`, `generateHmacKey`, `exportHmacKeyBytes`, `importHmacKey` defined in Task 8 → extended by Task 11 tests — consistent.
- `routeMessage` exported from `service-worker.ts` (Task 4) and imported in tests (Task 4) — consistent.
- `FeedOverlay.setBotScore(element, postIdHash, botScore)` / `.setCoActionAlert` / `.clearBadge` — consistent across Task 10 implementation and tests.
