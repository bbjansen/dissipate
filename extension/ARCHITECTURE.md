# Dissipate Extension — Architecture

## Module Map

```
extension/
├── manifest.json
├── manifest.firefox.json
├── vite.config.ts
├── vite.interceptor.config.ts
├── vitest.config.ts
├── eslint.config.ts
├── tests/
└── src/
    ├── entry/                          # Composition roots — may import anything
    │   ├── service-worker.ts           # MV3 service worker; registers all handlers
    │   ├── content-scripts/
    │   │   ├── x-feed.ts              # Main-world content script for X/Twitter
    │   │   ├── x-interceptor.ts       # MAIN-world XHR interceptor (separate Vite build)
    │   │   └── dashboard-bridge.ts    # Bridge between dashboard page and extension
    │   └── popup/
    │       ├── popup.html
    │       └── popup.ts
    │
    ├── modules/                        # Feature-vertical modules (single responsibility)
    │   ├── config/
    │   │   ├── index.ts               # Public API — only file other modules import
    │   │   ├── types.ts
    │   │   ├── handlers.ts            # GET_CONFIG, SET_TIER, ROTATE_KEYS, ...
    │   │   ├── key-manager.ts         # HMAC key generation and retrieval
    │   │   ├── auth.ts                # JWT handling
    │   │   ├── tier.ts                # Tier read/write + change events
    │   │   ├── runtime-flags.ts       # Debug toggles, feature flags
    │   │   └── message-policy.ts      # Sender classification and authorisation
    │   ├── observations/
    │   │   ├── index.ts
    │   │   ├── types.ts
    │   │   ├── handlers.ts            # COLLECT_OBSERVATION, GET_OBSERVATION_STATS
    │   │   ├── collector.ts           # Reads DOM via active platform adapter
    │   │   ├── hasher.ts              # HMAC-hashes post/author IDs and text
    │   │   ├── dp-noise.ts            # Applies Laplace noise to engagement counts
    │   │   ├── observation.repo.ts    # SQLite read/write for observations table
    │   │   ├── account.repo.ts        # SQLite read/write for accounts table
    │   │   └── upload.ts              # Sends ENQUEUE_UPLOAD to sync module
    │   ├── shield/
    │   │   ├── index.ts
    │   │   ├── types.ts
    │   │   ├── handlers.ts            # GET_SHIELD_DECISION, SHIELD_FEEDBACK, ...
    │   │   ├── score-cache.ts         # In-memory + KV-backed score cache
    │   │   ├── feed-observer.ts       # MutationObserver lifecycle on feed
    │   │   ├── overlay-renderer.ts    # DOM writes for hide/blur/warn
    │   │   ├── score-sync.ts          # Pulls scores; decodes shield-specific WS payloads
    │   │   └── audit.ts               # Audit logging for shield decisions
    │   ├── sync/
    │   │   ├── index.ts
    │   │   ├── types.ts
    │   │   ├── handlers.ts            # ENQUEUE_UPLOAD, FORCE_FLUSH, GET_SYNC_STATUS
    │   │   ├── ws-client.ts           # WebSocket transport: connect, reconnect, heartbeat
    │   │   ├── upload-queue.ts        # Persistent queue backed by upload-queue.kv
    │   │   └── api-client.ts          # REST calls; attaches auth from config module
    │   └── diagnostics/
    │       ├── index.ts
    │       ├── types.ts
    │       ├── handlers.ts            # GET_DEBUG_STATS, GET_AUDIT_LOG
    │       ├── stats-collector.ts     # Roll-up for popup display
    │       ├── audit-log.ts           # Append-only event log
    │       ├── badge.ts               # Extension badge updates
    │       └── handle-resolver.ts     # Resolves platform handles from hashes
    │
    ├── platform/                       # Platform adapters — orthogonal to modules
    │   ├── platform.contract.ts        # PlatformAdapter interface
    │   ├── platform.registry.ts        # Registry: resolve adapter by hostname
    │   └── twitter/
    │       ├── twitter.adapter.ts      # Implements PlatformAdapter for X/Twitter
    │       ├── twitter.selectors.ts    # DOM selectors (isolates selector churn)
    │       └── twitter.api-parser.ts  # Parses intercepted XHR responses
    │
    ├── storage/
    │   ├── sqlite/
    │   │   ├── driver.ts              # Opens OPFS DB; exposes exec/run/all/get
    │   │   ├── migration-runner.ts    # Applies pending migrations on startup
    │   │   ├── schema/                # Source-of-truth shape declarations (docs + drift test only)
    │   │   │   ├── accounts.sql
    │   │   │   ├── observations.sql
    │   │   │   └── debug_identity_map.sql
    │   │   └── migrations/            # Append-only, ordered, executed at runtime
    │   │       ├── 0001_baseline.sql
    │   │       └── README.md
    │   └── kv/
    │       ├── kv.contract.ts         # KVStore<T> interface
    │       ├── local-area.ts          # Factory for chrome.storage.local namespaces
    │       ├── session-area.ts        # Factory for chrome.storage.session namespaces
    │       └── namespaces/            # One file per typed namespace
    │           ├── auth-keys.kv.ts
    │           ├── shield-cache.kv.ts
    │           ├── upload-queue.kv.ts
    │           ├── tier-state.kv.ts
    │           ├── runtime-flags.kv.ts
    │           ├── audit.kv.ts
    │           ├── notifications.kv.ts
    │           ├── action-urls.kv.ts
    │           ├── handle-mappings.kv.ts
    │           └── sync-timestamps.kv.ts
    │
    ├── messaging/
    │   ├── envelope.ts                # MessageEnvelope type
    │   ├── handler-registry.ts        # defineHandlers() — typed handler map factory
    │   └── router.ts                  # ~50-LOC dispatcher; no domain knowledge
    │
    ├── shared/                         # Zero-dependency primitives
    │   ├── crypto/
    │   │   ├── hmac.ts                # importHmacKey, exportHmacKeyBytes, signHmac
    │   │   └── dp-noise.ts            # Laplace noise primitive
    │   ├── types/
    │   │   ├── observation.types.ts
    │   │   ├── platform.types.ts
    │   │   └── shield.types.ts
    │   └── validation/
    │       └── messages.ts
    │
    └── content-scripts/                # DOM-level scripts used by entry/content-scripts/
        ├── dom-filter.ts
        ├── feed-filter.ts
        ├── interaction-reporter.ts
        ├── observation.collector.ts
        ├── shield-overlay.ts
        └── ui/
            └── feed-overlay.ts
```

## Import Boundaries

Enforced by `eslint-plugin-boundaries`. Violations are compile-time errors.

| Layer                                        | May import from                                                                                       |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `shared/`, `messaging/envelope.ts`           | Nothing else in `src/`                                                                                |
| `storage/`                                   | `shared/` only                                                                                        |
| `platform/`                                  | `shared/` only                                                                                        |
| `messaging/router.ts`, `handler-registry.ts` | `shared/`, `messaging/envelope.ts`                                                                    |
| `modules/<X>/`                               | `shared/`, `storage/`, `platform/`, `messaging/`, internals of `modules/<X>/` — **not other modules** |
| `entry/`                                     | Everything (composition root)                                                                         |

Cross-module communication uses the message router — not direct imports between modules.

## Messaging Contract

### Router

`messaging/router.ts` is a ~50-LOC dispatcher with no domain knowledge. It receives every `chrome.runtime` message, looks up the registered handler by `MessageEnvelope.type`, and returns a typed `Result`.

```ts
// entry/service-worker.ts — composition root
import { router } from './messaging/router';
import { configHandlers } from './modules/config';
import { observationHandlers } from './modules/observations';
import { syncHandlers } from './modules/sync';
import { shieldHandlers } from './modules/shield';
import { diagnosticsHandlers } from './modules/diagnostics';

router.register(
  configHandlers,
  observationHandlers,
  syncHandlers,
  shieldHandlers,
  diagnosticsHandlers
);
router.listen();
```

### Handler Registry

Each module defines its handlers with `defineHandlers()` from `messaging/handler-registry.ts`:

```ts
// modules/shield/handlers.ts
import { defineHandlers } from '../../messaging/handler-registry';

export const shieldHandlers = defineHandlers({
  GET_SHIELD_DECISION: async (msg, ctx) => {
    /* ... */
  },
  SHIELD_FEEDBACK: async (msg, ctx) => {
    /* ... */
  },
});
```

The router dispatches to whichever handler map registered a given message type. Unknown types return `{ ok: false, error: { code: 'UNKNOWN_MESSAGE' } }`. Handler errors are caught and return `{ ok: false, error: { code: 'HANDLER_ERROR', message } }`.

### Inter-Module Communication

Modules never import from each other. Cross-module calls go through the router:

```ts
// modules/observations/upload.ts
chrome.runtime.sendMessage({ type: 'ENQUEUE_UPLOAD', payload: job });
// This reaches modules/sync/handlers.ts — no direct import needed.
```

## Data Flow — Observation Collection

This is the canonical end-to-end example:

```
DOM mutation detected
  → entry/content-scripts/x-feed.ts (MutationObserver)
  → platform/twitter/twitter.adapter detects post node
  → modules/observations/collector reads node + calls twitter.api-parser
  → modules/observations/hasher applies HMAC (key from config module via GET_CONFIG message)
  → modules/observations/dp-noise applies Laplace noise to engagement counts
  → modules/observations/observation.repo upserts into SQLite (via storage/sqlite/driver)
  → modules/observations/upload sends ENQUEUE_UPLOAD message
  → modules/sync/upload-queue persists job in upload-queue.kv namespace
  → modules/sync/ws-client drains queue and sends batch to backend
```

All data is HMAC-pseudonymised before leaving the device. The HMAC key is stored in `chrome.storage.session` via the `auth-keys.kv` namespace and never transmitted.

## Storage Policy

### SQLite — Schema and Migrations

`storage/sqlite/` uses a two-directory approach:

- **`schema/`** — source-of-truth declarations. These `.sql` files answer "what does the DB look like right now?" They are read by the drift test but are never executed at runtime.
- **`migrations/`** — append-only, ordered history. These files are executed by `migration-runner.ts` at service-worker startup.

The migration runner:

1. Ensures a `_schema_migrations` table exists (`filename TEXT PRIMARY KEY`, `applied_at INTEGER`).
2. Loads all `migrations/*.sql` files at build time via `import.meta.glob('./migrations/*.sql', { as: 'raw', eager: true })`.
3. Diffs against recorded rows; runs new files in filename-sort order, each inside its own transaction.
4. Halts and logs the offending filename on any SQL error.

The drift test (`tests/storage/`) applies all migrations to a fresh in-memory DB and asserts the resulting `sqlite_schema` matches `schema/*.sql`. If they diverge, either a migration is missing or `schema/` is stale.

### KV — `chrome.storage` Namespaces

`storage/kv/` provides typed wrappers over `chrome.storage`. Every call site uses a namespace store — raw `chrome.storage.*.get/set` calls outside `storage/kv/` are blocked by ESLint.

Each namespace is one file under `namespaces/`. It declares the storage area (`local` or `session`), the key, and a Zod schema for read-time validation:

```ts
// storage/kv/namespaces/auth-keys.kv.ts
import { z } from 'zod';
import { localKv } from '../local-area';

const AuthKeysSchema = z.object({ hmacKey: z.string(), jwt: z.string().optional() });
export type AuthKeys = z.infer<typeof AuthKeysSchema>;
export const authKeysStore = localKv<AuthKeys>('config:auth-keys', AuthKeysSchema);
```

The `KVStore<T>` contract (`storage/kv/kv.contract.ts`) exposes `get()`, `set()`, `remove()`, and `onChange()`. On schema mismatch at read time, the store logs a structured event to the diagnostics audit log and returns `null` — the service worker does not crash.

Storage key format: `<module>:<concept>` (e.g., `shield:cache`, `sync:upload-queue`).

## Naming Conventions

| Kind                  | Convention                                                                                           | Example                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Folders               | kebab-case, singular for modules                                                                     | `modules/shield/`, `platform/twitter/`              |
| Files                 | kebab-case, descriptive noun(-suffix)                                                                | `score-cache.ts`, `ws-client.ts`                    |
| `.repo.ts`            | SQLite repository                                                                                    | `observation.repo.ts`                               |
| `.kv.ts`              | `chrome.storage` namespace                                                                           | `auth-keys.kv.ts`                                   |
| `.adapter.ts`         | Platform adapter implementation                                                                      | `twitter.adapter.ts`                                |
| `.contract.ts`        | Interface-only file                                                                                  | `kv.contract.ts`, `platform.contract.ts`            |
| `.sql`                | Schema declaration or migration                                                                      | `0001_baseline.sql`, `accounts.sql`                 |
| Reserved (do not use) | `.service.ts`, `.manager.ts` as generic suffix, `.util.ts` (use `shared/util/<specific>.ts` instead) | —                                                   |
| Classes               | PascalCase; no `Service` suffix; `Manager` only if the class genuinely manages a lifecycle           | `ScoreCache`, `WsClient`, `KeyManager`              |
| Functions             | camelCase, verb-first                                                                                | `collectObservation()`, `applyDpNoise()`            |
| Constants             | `SCREAMING_SNAKE` for module-level immutables                                                        | `SHIELD_CACHE_TTL_MS`                               |
| Message types         | `SCREAMING_SNAKE`, verb-noun                                                                         | `GET_SHIELD_DECISION`, `ENQUEUE_UPLOAD`             |
| `chrome.storage` keys | `<module>:<concept>`                                                                                 | `config:auth-keys`, `sync:upload-queue`             |
| SQL tables            | snake_case, plural                                                                                   | `observations`, `accounts`                          |
| SQL columns           | snake_case                                                                                           | `author_id_hash`, `first_seen_at`                   |
| Migration files       | `NNNN_snake_case_description.sql`                                                                    | `0001_baseline.sql`, `0002_add_cascade_columns.sql` |

ESLint enforcement (`eslint.config.ts`): `unicorn/filename-case` (kebab-case), `eslint-plugin-boundaries` (import rules above), `no-restricted-syntax` (raw `chrome.storage` outside `storage/kv/`), `import/order` (enforced grouping). All rules run as errors.

## Practical Recipes

### Add a new message type

1. Pick a `SCREAMING_SNAKE` verb-noun name, e.g., `RESET_SHIELD_CACHE`.
2. Add the handler to the owning module's `handlers.ts`:
   ```ts
   // modules/shield/handlers.ts
   export const shieldHandlers = defineHandlers({
     // ... existing handlers ...
     RESET_SHIELD_CACHE: async (_msg, _ctx) => {
       await scoreCache.clear();
       return { cleared: true };
     },
   });
   ```
3. No changes to `router.ts` or `service-worker.ts` — the handler map is already registered.
4. Add a test under `tests/modules/shield/` covering the new handler.

### Add a new KV namespace

1. Create `src/storage/kv/namespaces/<module>-<concept>.kv.ts`:

   ```ts
   import { z } from 'zod';
   import { localKv } from '../local-area'; // or session-area for session-scoped data

   const MySchema = z.object({ value: z.number() });
   export type MyData = z.infer<typeof MySchema>;
   export const myStore = localKv<MyData>('module:concept', MySchema);
   ```

2. Import and use `myStore` from the owning module. Do not call `chrome.storage` directly.
3. Add a test under `tests/storage/kv/` verifying round-trip and schema rejection.

### Add a new SQL migration

1. Determine the next sequence number from existing files in `src/storage/sqlite/migrations/`.
2. Create `src/storage/sqlite/migrations/NNNN_description.sql` with pure SQL:
   ```sql
   -- 0002_add_cascade_columns.sql
   ALTER TABLE observations ADD COLUMN cascade_depth INTEGER NOT NULL DEFAULT 0;
   ```
3. Update `src/storage/sqlite/schema/<table>.sql` to reflect the new shape.
4. Run the drift test to confirm `schema/` and the post-migration `sqlite_schema` agree:
   ```bash
   pnpm -C extension test --run
   ```
5. Never edit or delete an existing migration file. Only append.

### Add a new feature module

1. Create the directory and required files:
   ```
   src/modules/<name>/
   ├── index.ts       # exports + re-exports handlers
   ├── types.ts
   ├── handlers.ts    # defineHandlers({ ... })
   └── <implementation>.ts
   ```
2. The `index.ts` must export the handler map:
   ```ts
   export { myModuleHandlers } from './handlers';
   export type { MyPublicType } from './types';
   ```
3. Register handlers in `src/entry/service-worker.ts`:
   ```ts
   import { myModuleHandlers } from '../modules/<name>';
   router.register(/* existing */, myModuleHandlers);
   ```
4. If the module needs SQLite, add repos using `storage/sqlite/driver.ts`. If it needs KV, add a namespace under `storage/kv/namespaces/`.
5. Other modules must not import from `modules/<name>/` directly — use message passing via the router.
6. Add tests under `tests/modules/<name>/` mirroring the source layout.
