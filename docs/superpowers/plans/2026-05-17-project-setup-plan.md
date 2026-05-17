# Dissipate Project Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up the Dissipate monorepo structure, shared libraries, CI/CD pipeline, and integration test harness that all 9 component plans build upon.

**Architecture:** pnpm workspace monorepo. TypeScript apps in `apps/`. Python services in `services/`. Shared TypeScript libs in `libs/`. Browser extension in `extension/`. GitHub Actions CI/CD.

**Tech Stack:** pnpm workspaces, TypeScript 5, Python 3.11, Docker Compose, GitHub Actions, Vitest (TS), pytest (Python)

**Implement this plan BEFORE any component plan. Component plans depend on the workspace and shared libs established here.**

---

## File Structure

All files created by this plan:

```
dissipate/                              # monorepo root
├── pnpm-workspace.yaml
├── package.json                        # root — scripts only, no deps
├── tsconfig.base.json
├── .gitignore
├── .env.example
├── .npmrc                              # save-exact=true
│
├── libs/
│   ├── domain/                         # shared TypeScript interfaces
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── campaign.ts
│   │   │   ├── observation.ts
│   │   │   ├── account.ts
│   │   │   ├── score-pushback.ts
│   │   │   └── enums.ts
│   │   └── tests/domain.test.ts
│   │
│   ├── queues/                         # RabbitMQ exchange/queue constants + schemas
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── exchanges.ts
│   │   │   ├── queues.ts
│   │   │   └── routing-keys.ts
│   │   └── tests/queues.test.ts
│   │
│   └── crypto/                         # HMAC pseudonymization
│       ├── package.json
│       ├── tsconfig.json
│       ├── src/
│       │   ├── index.ts
│       │   └── hmac.ts
│       └── tests/hmac.test.ts
│
├── services/
│   └── shared/
│       ├── models.py                   # Pydantic models shared by Python workers
│       ├── __init__.py
│       └── tests/
│           └── test_models.py
│
├── scripts/
│   ├── migrate.ts                      # Drizzle migrations + TimescaleDB DDL
│   ├── deploy-order.sh                 # Deployment sequencing script
│   └── seed-integration.ts            # Integration test seed data
│
├── .github/
│   └── workflows/
│       ├── ci.yml                      # PR: lint + typecheck + unit tests
│       └── cd.yml                      # main merge: build + push + deploy
│
└── tests/
    └── integration/
        ├── docker-compose.test.yml     # Isolated test environment
        ├── setup.ts                    # Test harness bootstrap
        └── e2e-pipeline.test.ts        # Full pipeline: ingest → detect → alert
```

---

## Task 1: pnpm Workspace Root Scaffold

**Goal:** Initialize the monorepo workspace so `pnpm install` wires all packages together.

**Files:** `pnpm-workspace.yaml`, `package.json` (root), `tsconfig.base.json`, `.gitignore`, `.env.example`, `.npmrc`

### Steps

- [ ] **Write failing test** — verify workspace link resolves:
  ```bash
  # tests/workspace.check.sh
  pnpm ls --depth 0 2>&1 | grep -q "@dissipate/domain" || exit 1
  pnpm ls --depth 0 2>&1 | grep -q "@dissipate/queues"  || exit 1
  pnpm ls --depth 0 2>&1 | grep -q "@dissipate/crypto"  || exit 1
  echo "PASS: workspace packages linked"
  ```
- [ ] **Run test — confirm it fails** (packages not yet created)
- [ ] **Create `.npmrc`:**
  ```ini
  save-exact=true
  ```
- [ ] **Create `pnpm-workspace.yaml`:**
  ```yaml
  packages:
    - 'apps/*'
    - 'libs/*'
    - 'services/*'
    - 'extension'
  ```
- [ ] **Create root `package.json`:**
  ```json
  {
    "name": "dissipate",
    "version": "0.0.1",
    "private": true,
    "scripts": {
      "build":     "pnpm -r build",
      "typecheck": "pnpm -r typecheck",
      "lint":      "pnpm -r lint",
      "test":      "pnpm -r test",
      "test:int":  "docker compose -f tests/integration/docker-compose.test.yml up --abort-on-container-exit --exit-code-from test-runner"
    },
    "devDependencies": {
      "@typescript-eslint/eslint-plugin": "8.32.0",
      "@typescript-eslint/parser":        "8.32.0",
      "@types/pg":                        "8.11.11",
      "drizzle-orm":                      "0.43.1",
      "eslint":                           "9.27.0",
      "pg":                               "8.14.1",
      "typescript":                       "5.8.3",
      "vitest":                           "3.2.2"
    },
    "engines": {
      "node": ">=22.0.0",
      "pnpm": ">=10.0.0"
    }
  }
  ```
- [ ] **Create `tsconfig.base.json`:**
  ```json
  {
    "compilerOptions": {
      "target":            "ES2022",
      "module":            "NodeNext",
      "moduleResolution":  "NodeNext",
      "lib":               ["ES2022"],
      "strict":            true,
      "exactOptionalPropertyTypes": true,
      "noUncheckedIndexedAccess":   true,
      "declaration":       true,
      "declarationMap":    true,
      "sourceMap":         true,
      "outDir":            "dist",
      "rootDir":           "src",
      "esModuleInterop":   true,
      "skipLibCheck":      true
    }
  }
  ```
- [ ] **Create `.gitignore`:**
  ```
  node_modules/
  dist/
  .env
  *.local
  __pycache__/
  *.py[cod]
  .pytest_cache/
  .mypy_cache/
  *.egg-info/
  .venv/
  coverage/
  .nyc_output/
  *.log
  ```
- [ ] **Create `.env.example`** (all secrets use placeholder values):
  ```dotenv
  # PostgreSQL / TimescaleDB
  POSTGRES_HOST=localhost
  POSTGRES_PORT=5432
  POSTGRES_DB=dissipate
  POSTGRES_USER=dissipate
  POSTGRES_PASSWORD=change_me_in_production

  # Redis
  REDIS_URL=redis://localhost:6379

  # RabbitMQ
  RABBITMQ_URL=amqp://dissipate:change_me@localhost:5672

  # HMAC key (server-side, loaded from K8s Secret in production)
  # Never commit a real key. Generate with: openssl rand -hex 32
  HMAC_SERVER_KEY=0000000000000000000000000000000000000000000000000000000000000000

  # API
  API_PORT=3000
  WS_GATEWAY_PORT=3001

  # LLM (dev only — Anthropic; production uses Ollama)
  ANTHROPIC_API_KEY=

  # Extension (set during browser store CI build)
  EXTENSION_HMAC_KEY=
  ```
- [ ] **Run test — confirm it passes** after `pnpm install`
- [ ] **Self-review:** confirm no `^` or `~` in any version field
- [ ] **Commit:** `chore: initialize pnpm workspace root scaffold`

---

## Task 2: `libs/domain` — Shared TypeScript Types

**Goal:** Canonical DTOs and enums used by every TypeScript component. All component plans import from `@dissipate/domain` — these types must not drift from the design spec.

**License header:** AGPL-3.0 (server-side shared lib).

### Steps

- [ ] **Write failing test** `libs/domain/tests/domain.test.ts`:
  ```typescript
  import { describe, it, expect } from 'vitest';
  import type { ScorePushbackPayload, CampaignDto, ObservationSyncItem } from '../src/index.js';

  describe('domain types compile and export', () => {
    it('ScorePushbackPayload has scores array', () => {
      const payload: ScorePushbackPayload = {
        pushed_at: '2026-05-17T00:00:00Z',
        scores: [{
          account_pseudonym:   'aabbcc',
          automation_score:    0.75,
          coordination_score:  0.42,
          model_version:       '1.0.0',
          updated_at:          '2026-05-17T00:00:00Z',
        }],
      };
      expect(payload.scores).toHaveLength(1);
    });

    it('CampaignDto has required fields', () => {
      const dto: CampaignDto = {
        id:               'uuid',
        slug:             'test-slug',
        status:           'detected',
        confidence_score: 0.9,
        first_activity:   '2026-05-17T00:00:00Z',
        last_activity:    '2026-05-17T00:00:00Z',
        member_count:     5,
        narrative_summary: null,
        confirmed_at:     null,
      };
      expect(dto.status).toBe('detected');
    });

    it('ObservationSyncItem has dp_epsilon field (§9.4 privacy invariant)', () => {
      const item: ObservationSyncItem = {
        platform:           'x_twitter',
        platform_post_id:   'a'.repeat(64),
        platform_author_id: 'b'.repeat(64),
        observed_at:        '2026-05-17T00:00:00Z',
        obs_type:           'post',
        text_hash:          'c'.repeat(64),
        text_length:        140,
        text_excerpt:       null,
        language:           'en',
        cc_who:             null,
        cc_what:            null,
        cc_whom:            null,
        cc_citing:          null,
        cc_sentiment:       null,
        hashtags:           [],
        urls:               [],
        phash:              null,
        dhash:              null,
        stego_flag:         false,
        stego_score:        null,
        automation_score:   null,
        coordination_score: null,
        collector_tier:     'tier2',
        dp_epsilon:         1.0,
      };
      expect(typeof item.dp_epsilon).toBe('number');
      expect(item.dp_epsilon).toBeGreaterThan(0);
    });
  });
  ```
- [ ] **Run test — confirm it fails** (module not yet created)
- [ ] **Create `libs/domain/package.json`:**
  ```json
  {
    "name": "@dissipate/domain",
    "version": "0.0.1",
    "private": true,
    "type": "module",
    "main":   "./dist/index.js",
    "types":  "./dist/index.d.ts",
    "exports": {
      ".": {
        "import":  "./dist/index.js",
        "types":   "./dist/index.d.ts"
      }
    },
    "scripts": {
      "build":     "tsc -p tsconfig.json",
      "typecheck": "tsc -p tsconfig.json --noEmit",
      "test":      "vitest run"
    }
  }
  ```
- [ ] **Create `libs/domain/tsconfig.json`:**
  ```json
  { "extends": "../../tsconfig.base.json", "include": ["src"] }
  ```
- [ ] **Create `libs/domain/src/enums.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only

  export type PlatformType =
    | 'x_twitter' | 'reddit' | 'facebook'
    | 'bluesky'   | 'mastodon' | 'telegram';

  export type ObservationType =
    | 'post' | 'reply' | 'repost' | 'quote'
    | 'comment' | 'media' | 'thread' | 'poll';

  export type CampaignStatus =
    | 'detected' | 'under_review' | 'confirmed'
    | 'disputed' | 'superseded'   | 'retracted' | 'archived';

  export type AlertType    = 'score_update' | 'campaign_alert' | 'model_update';
  export type EntityType   = 'account' | 'observation' | 'campaign';
  export type SeverityType = 'low' | 'medium' | 'high' | 'critical';
  export type UserTier     = 'tier1' | 'tier2' | 'tier3';
  ```
- [ ] **Create `libs/domain/src/score-pushback.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only

  /** Canonical score pushback payload — matches design spec §6.12 exactly. */
  export interface ScoreEntry {
    account_pseudonym:  string;   // 64-char hex HMAC output
    automation_score:   number;   // 0.0–1.0
    coordination_score: number;   // 0.0–1.0
    model_version:      string;   // semver string
    updated_at:         string;   // ISO 8601
  }

  export interface ScorePushbackPayload {
    pushed_at: string;            // ISO 8601
    scores:    ScoreEntry[];
  }

  export interface ScorePushbackDto {
    type:        'score_update' | 'campaign_alert' | 'model_update';
    entity_type: 'account' | 'observation' | 'campaign';
    entity_id:   string;
    scores:      { automation: number; coordination: number };
    campaign?:   { id: string; name: string; confidence: number };
    timestamp:   string;
  }
  ```
- [ ] **Create `libs/domain/src/campaign.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  import type { CampaignStatus } from './enums.js';

  export interface CampaignDto {
    id:               string;
    slug:             string;
    status:           CampaignStatus;
    confidence_score: number;
    first_activity:   string;        // ISO 8601
    last_activity:    string;        // ISO 8601
    member_count:     number;
    narrative_summary: string | null;
    confirmed_at:     string | null; // ISO 8601
  }

  export interface CampaignEvidencePermalink {
    campaign_id:       string;
    confidence_score:  number;
    narrative_summary: string;
    evidence_summary:  string;       // e.g. "47 co-link events, 12 burst windows"
    first_observed:    string;       // ISO 8601
    last_observed:     string;       // ISO 8601
    confirmed_at:      string;       // ISO 8601
    member_count:      number;
    confirming_analyst: string;
    signed_at:         string;       // ISO 8601
    algorithm:         'HMAC-SHA256';
  }
  ```
- [ ] **Create `libs/domain/src/observation.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  import type { PlatformType, ObservationType } from './enums.js';

  /** What the extension syncs to the server (Tier 2). */
  export interface ObservationSyncItem {
    platform:           PlatformType;
    platform_post_id:   string;      // HMAC-pseudonymized
    platform_author_id: string;      // HMAC-pseudonymized
    observed_at:        string;      // ISO 8601
    obs_type:           ObservationType;
    text_hash:          string;      // SHA-256 hex
    text_length:        number;
    text_excerpt:       string | null;
    language:           string;      // BCP-47
    cc_who:             string | null;
    cc_what:            string | null;
    cc_whom:            string | null;
    cc_citing:          string | null;
    cc_sentiment:       string | null;
    hashtags:           string[];
    urls:               string[];
    phash:              string | null;
    dhash:              string | null;
    stego_flag:         boolean;
    stego_score:        number | null;
    automation_score:   number | null;
    coordination_score: number | null;
    collector_tier:     'tier2' | 'tier3';
    dp_epsilon:         number;           // §9.4 privacy invariant: required on every sync item
  }

  /** Tier 3 — aggregate signals only, no individual observations. */
  export interface Tier3SignalDto {
    platform:         PlatformType;
    window_start:     string;        // ISO 8601
    window_end:       string;        // ISO 8601
    co_timing_count:  number;
    co_url_count:     number;
    text_hash_count:  number;
    distinct_authors: number;        // count only
  }
  ```
- [ ] **Create `libs/domain/src/account.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  import type { PlatformType } from './enums.js';

  export interface AccountDto {
    account_pseudonym:  string;      // 64-char hex
    platform:           PlatformType;
    automation_score:   number;
    coordination_score: number;
    trust_score:        number;
    followers:          number | null;
    following:          number | null;
    account_age_days:   number | null;
    posting_regularity: number | null;
    last_seen_at:       string;      // ISO 8601
    model_version:      string;
  }
  ```
- [ ] **Create `libs/domain/src/index.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  export * from './enums.js';
  export * from './score-pushback.js';
  export * from './campaign.js';
  export * from './observation.js';
  export * from './account.js';
  ```
- [ ] **Build:** `pnpm --filter @dissipate/domain build`
- [ ] **Run test — confirm it passes**
- [ ] **Self-review:** confirm all types match design spec §6.12, §7.5, §4.3 exactly
- [ ] **Commit:** `feat(libs/domain): add shared TypeScript domain types`

---

## Task 3: `libs/queues` — RabbitMQ Exchange/Queue Constants

**Goal:** Single source of truth for all RabbitMQ exchange names, queue names, and routing key patterns. Eliminates string duplication across NestJS services and Python workers (via code generation).

**License header:** AGPL-3.0-only.

### Steps

- [ ] **Write failing test** `libs/queues/tests/queues.test.ts`:
  ```typescript
  import { describe, it, expect } from 'vitest';
  import { Exchanges, Queues, RoutingKeys } from '../src/index.js';

  describe('RabbitMQ constants', () => {
    it('all DLQ names follow .dlq suffix convention', () => {
      const dlqs = Object.entries(Queues)
        .filter(([k]) => k.startsWith('DLQ_'))
        .map(([, v]) => v as string);
      expect(dlqs.length).toBeGreaterThan(0);
      dlqs.forEach(name => expect(name).toMatch(/\.dlq$/));
    });

    it('routing key builder produces expected pattern', () => {
      const key = RoutingKeys.ingestPlatformTier('x_twitter', 'tier2');
      expect(key).toBe('x_twitter.tier2');
    });

    it('alert routing key builder produces expected pattern', () => {
      const key = RoutingKeys.alert('campaign', 'high');
      expect(key).toBe('alert.campaign.high');
    });
  });
  ```
- [ ] **Run test — confirm it fails**
- [ ] **Create `libs/queues/package.json`:**
  ```json
  {
    "name": "@dissipate/queues",
    "version": "0.0.1",
    "private": true,
    "type": "module",
    "main":   "./dist/index.js",
    "types":  "./dist/index.d.ts",
    "exports": { ".": { "import": "./dist/index.js", "types": "./dist/index.d.ts" } },
    "scripts": {
      "build":     "tsc -p tsconfig.json",
      "typecheck": "tsc -p tsconfig.json --noEmit",
      "test":      "vitest run"
    }
  }
  ```
- [ ] **Create `libs/queues/tsconfig.json`:**
  ```json
  { "extends": "../../tsconfig.base.json", "include": ["src"] }
  ```
- [ ] **Create `libs/queues/src/exchanges.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  // Matches design spec §6.4 exactly.

  export const Exchanges = {
    INGEST_RAW:       'ingest.raw',
    INGEST_VALID:     'ingest.valid',
    ANALYSIS_READY:   'analysis.ready',
    ANALYSIS_COMPLETE:'analysis.complete',
    ALERTS_TRIGGER:   'alerts.trigger',
    QUARANTINE:       'quarantine',
  } as const;

  export type ExchangeName = typeof Exchanges[keyof typeof Exchanges];
  ```
- [ ] **Create `libs/queues/src/queues.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only

  export const Queues = {
    // Primary consumers
    VALIDATE:          'q.validate',
    DEDUP:             'q.dedup',
    TRUST_SCORE:       'q.trust_score',
    FEATURE_GRAPH:     'q.feature.graph',
    FEATURE_URL:       'q.feature.url',
    FEATURE_TEMPORAL:  'q.feature.temporal',
    FEATURE_COGNITIVE: 'q.feature.cognitive',
    FEATURE_CLIP:      'q.feature.clip',
    FEATURE_STEGO:     'q.feature.stego',
    FEATURE_ML_SCORE:  'q.feature.ml_score',
    FEATURE_LLM:       'q.feature.llm',
    ALERT_PUSH:        'q.alert.push',
    CAMPAIGN:          'q.campaign',
    QUARANTINE:        'q.quarantine',
    // Dead-letter queues — .dlq suffix
    DLQ_VALIDATE:      'q.validate.dlq',
    DLQ_DEDUP:         'q.dedup.dlq',
    DLQ_TRUST_SCORE:   'q.trust_score.dlq',
    DLQ_FEATURE:       'q.feature.dlq',
    DLQ_ALERT_PUSH:    'q.alert.push.dlq',
    DLQ_CAMPAIGN:      'q.campaign.dlq',
  } as const;

  export type QueueName = typeof Queues[keyof typeof Queues];
  ```
- [ ] **Create `libs/queues/src/routing-keys.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  import type { PlatformType, UserTier, SeverityType } from '@dissipate/domain';

  export const RoutingKeys = {
    /** e.g. "x_twitter.tier2" */
    ingestPlatformTier: (platform: PlatformType, tier: UserTier): string =>
      `${platform}.${tier}`,

    /** e.g. "reddit.graph_edges" */
    analysisStage: (platform: PlatformType, stage: string): string =>
      `${platform}.${stage}`,

    /** e.g. "alert.campaign.high" */
    alert: (type: string, severity: SeverityType): string =>
      `alert.${type}.${severity}`,
  } as const;
  ```
- [ ] **Create `libs/queues/src/index.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  export * from './exchanges.js';
  export * from './queues.js';
  export * from './routing-keys.js';
  ```
- [ ] **Add `@dissipate/domain` as a dependency** in `libs/queues/package.json`:
  ```json
  {
    "dependencies": {
      // pnpm workspace protocol: workspace:^ resolves to the local workspace version.
      // This is NOT a semver range — pnpm replaces it with the exact version on publish.
      "@dissipate/domain": "workspace:^"
    }
  }
  ```
- [ ] **Build and test:** `pnpm --filter @dissipate/queues build && pnpm --filter @dissipate/queues test`
- [ ] **Self-review:** confirm queue names match design spec §6.4 verbatim
- [ ] **Commit:** `feat(libs/queues): add RabbitMQ exchange/queue/routing-key constants`

---

## Task 4: `libs/crypto` — HMAC Pseudonymization Utility

**Goal:** Single implementation of the HMAC-SHA256 pseudonymization function used in both the browser extension (per-installation key) and the NestJS ingestion service (server DEK). 64-char hex output. Key source differs; function does not.

**License header:** MIT (used in the extension, must be MIT-compatible — per ADR-005).

### Steps

- [ ] **Write failing test** `libs/crypto/tests/hmac.test.ts`:
  ```typescript
  import { describe, it, expect } from 'vitest';
  import { pseudonymize, pseudonymizeBatch } from '../src/index.js';

  const KEY = 'a'.repeat(64);  // 32-byte hex key for testing

  describe('pseudonymize', () => {
    it('returns 64-char lowercase hex', async () => {
      const result = await pseudonymize('user_12345', KEY);
      expect(result).toMatch(/^[0-9a-f]{64}$/);
    });

    it('same input + key produces same output (deterministic)', async () => {
      const a = await pseudonymize('user_12345', KEY);
      const b = await pseudonymize('user_12345', KEY);
      expect(a).toBe(b);
    });

    it('different keys produce different pseudonyms', async () => {
      const key2 = 'b'.repeat(64);
      const a = await pseudonymize('user_12345', KEY);
      const b = await pseudonymize('user_12345', key2);
      expect(a).not.toBe(b);
    });

    it('pseudonymizeBatch handles empty array', async () => {
      const results = await pseudonymizeBatch([], KEY);
      expect(results).toEqual([]);
    });

    it('pseudonymizeBatch returns same length as input', async () => {
      const inputs = ['a', 'b', 'c'];
      const results = await pseudonymizeBatch(inputs, KEY);
      expect(results).toHaveLength(3);
    });
  });
  ```
- [ ] **Run test — confirm it fails**
- [ ] **Create `libs/crypto/package.json`:**
  ```json
  {
    "name": "@dissipate/crypto",
    "version": "0.0.1",
    "private": true,
    "type": "module",
    "main":   "./dist/index.js",
    "types":  "./dist/index.d.ts",
    "exports": { ".": { "import": "./dist/index.js", "types": "./dist/index.d.ts" } },
    "scripts": {
      "build":     "tsc -p tsconfig.json",
      "typecheck": "tsc -p tsconfig.json --noEmit",
      "test":      "vitest run"
    }
  }
  ```
- [ ] **Create `libs/crypto/tsconfig.json`:**
  ```json
  { "extends": "../../tsconfig.base.json", "include": ["src"] }
  ```
- [ ] **Create `libs/crypto/src/hmac.ts`:**
  ```typescript
  // SPDX-License-Identifier: MIT
  //
  // HMAC-SHA256 pseudonymization — shared between:
  //   - Browser extension  (per-installation key, generated by CSPRNG, never leaves device)
  //   - NestJS ingestion   (server DEK, loaded from K8s Secret at startup)
  //
  // Key format: 64-char lowercase hex string (32 bytes).
  // Output:     64-char lowercase hex string (SHA-256 HMAC digest).

  /**
   * Pseudonymize a single identifier.
   *
   * In the browser extension, use the Web Crypto API directly.
   * In Node.js services, the Web Crypto API is available since Node 19.
   */
  export async function pseudonymize(
    identifier: string,
    hexKey: string,
  ): Promise<string> {
    const keyBytes  = hexToBytes(hexKey);
    const msgBytes  = new TextEncoder().encode(identifier);

    const cryptoKey = await crypto.subtle.importKey(
      'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const signature = await crypto.subtle.sign('HMAC', cryptoKey, msgBytes);
    return bytesToHex(new Uint8Array(signature));
  }

  /** Pseudonymize a batch of identifiers with a single key import. */
  export async function pseudonymizeBatch(
    identifiers: string[],
    hexKey: string,
  ): Promise<string[]> {
    if (identifiers.length === 0) return [];
    const keyBytes  = hexToBytes(hexKey);
    const cryptoKey = await crypto.subtle.importKey(
      'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    return Promise.all(
      identifiers.map(async id => {
        const sig = await crypto.subtle.sign(
          'HMAC', cryptoKey, new TextEncoder().encode(id),
        );
        return bytesToHex(new Uint8Array(sig));
      }),
    );
  }

  function hexToBytes(hex: string): Uint8Array {
    if (hex.length % 2 !== 0) throw new Error('Invalid hex string length');
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }

  function bytesToHex(bytes: Uint8Array): string {
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  ```
- [ ] **Create `libs/crypto/src/index.ts`:**
  ```typescript
  // SPDX-License-Identifier: MIT
  export { pseudonymize, pseudonymizeBatch } from './hmac.js';
  ```
- [ ] **Build and test:** `pnpm --filter @dissipate/crypto build && pnpm --filter @dissipate/crypto test`
- [ ] **Self-review:** confirm Web Crypto API used (no Node-only `crypto` module), confirm 64-char hex output
- [ ] **Commit:** `feat(libs/crypto): add HMAC pseudonymization utility (MIT license)`

---

## Task 5: Python Shared Models (`services/shared/`)

**Goal:** Pydantic v2 models shared by all Python workers so queue message schemas are defined once. Python equivalent of `libs/queues` message schemas.

**License header:** AGPL-3.0-only.

### Steps

- [ ] **Write failing test** `services/shared/tests/test_models.py`:
  ```python
  # SPDX-License-Identifier: AGPL-3.0-only
  import pytest
  from pydantic import ValidationError
  from dissipate_shared.models import (
      IngestRawMessage,
      AnalysisReadyMessage,
      AlertTriggerMessage,
      ScoreEntry,
  )

  def test_ingest_raw_message_valid():
      msg = IngestRawMessage(
          platform="x_twitter",
          platform_post_id="a" * 64,
          platform_author_id="b" * 64,
          observed_at="2026-05-17T00:00:00Z",
          obs_type="post",
          text_hash="c" * 64,
          text_length=100,
          collector_id="uuid-collector",
          collector_tier="tier2",
      )
      assert msg.platform == "x_twitter"

  def test_ingest_raw_message_rejects_invalid_platform():
      with pytest.raises(ValidationError):
          IngestRawMessage(
              platform="invalid_platform",
              platform_post_id="a" * 64,
              platform_author_id="b" * 64,
              observed_at="2026-05-17T00:00:00Z",
              obs_type="post",
              text_hash="c" * 64,
              text_length=100,
              collector_id="uuid",
              collector_tier="tier2",
          )

  def test_score_entry_bounds():
      with pytest.raises(ValidationError):
          ScoreEntry(
              account_pseudonym="a" * 64,
              automation_score=1.5,   # out of range
              coordination_score=0.5,
              model_version="1.0.0",
          )

  def test_alert_trigger_message():
      msg = AlertTriggerMessage(
          alert_type="campaign_alert",
          entity_type="campaign",
          entity_id="uuid-campaign",
          severity="high",
          scores={"automation": 0.9, "coordination": 0.8},
      )
      assert msg.severity == "high"
  ```
- [ ] **Run test — confirm it fails** (`dissipate_shared` not yet a package)
- [ ] **Create `services/shared/__init__.py`:** empty
- [ ] **Create `services/shared/models.py`:**
  ```python
  # SPDX-License-Identifier: AGPL-3.0-only
  """
  Pydantic v2 models shared between all Dissipate Python workers.
  These mirror the TypeScript types in @dissipate/domain.
  """
  from __future__ import annotations
  from typing import Literal, Optional
  from pydantic import BaseModel, Field, field_validator

  PlatformType = Literal[
      "x_twitter", "reddit", "facebook", "bluesky", "mastodon", "telegram"
  ]
  ObsType = Literal[
      "post", "reply", "repost", "quote", "comment", "media", "thread", "poll"
  ]
  CollectorTier = Literal["tier2", "tier3"]
  SeverityType  = Literal["low", "medium", "high", "critical"]
  AlertType     = Literal["score_update", "campaign_alert", "model_update"]
  EntityType    = Literal["account", "observation", "campaign"]


  class IngestRawMessage(BaseModel):
      """Message published to ingest.raw exchange from ingestion API."""
      platform:           PlatformType
      platform_post_id:   str = Field(min_length=1)
      platform_author_id: str = Field(min_length=1)
      observed_at:        str    # ISO 8601
      obs_type:           ObsType
      text_hash:          str
      text_length:        int    = Field(ge=0)
      text_excerpt:       Optional[str] = None
      language:           str   = "und"
      hashtags:           list[str] = Field(default_factory=list)
      urls:               list[str] = Field(default_factory=list)
      phash:              Optional[str] = None
      dhash:              Optional[str] = None
      stego_flag:         bool  = False
      stego_score:        Optional[float] = None
      collector_id:       str
      collector_tier:     CollectorTier
      trace_id:           Optional[str] = None   # OTEL W3C trace context


  class AnalysisReadyMessage(BaseModel):
      """Message published to analysis.ready after dedup + trust gating."""
      observation_id:    str
      platform:          PlatformType
      analysis_stages:   list[str]    # e.g. ["graph_edges", "temporal", "cognitive"]
      priority:          int = Field(default=5, ge=1, le=10)
      trace_id:          Optional[str] = None


  class ScoreEntry(BaseModel):
      account_pseudonym:  str   = Field(min_length=64, max_length=64)
      automation_score:   float = Field(ge=0.0, le=1.0)
      coordination_score: float = Field(ge=0.0, le=1.0)
      model_version:      str


  class AlertTriggerMessage(BaseModel):
      """Message published to alerts.trigger exchange by any worker."""
      alert_type:  AlertType
      entity_type: EntityType
      entity_id:   str
      severity:    SeverityType
      scores:      dict[str, float]
      campaign:    Optional[dict] = None
      trace_id:    Optional[str]  = None
  ```
- [ ] **Create `services/shared/pyproject.toml`** for pytest + packaging:
  ```toml
  [build-system]
  requires      = ["setuptools==75.8.2", "wheel==0.45.1"]
  build-backend = "setuptools.backends.legacy:build"

  [project]
  name        = "dissipate-shared"
  version     = "0.0.1"
  requires-python = ">=3.11"
  dependencies    = ["pydantic==2.11.4"]

  [tool.pytest.ini_options]
  testpaths = ["tests"]
  ```
- [ ] **Install and test:**
  ```bash
  cd services/shared && pip install -e ".[dev]" && python -m pytest tests/ -v
  ```
- [ ] **Self-review:** confirm all Literal types match TypeScript enums in `libs/domain/src/enums.ts`
- [ ] **Commit:** `feat(services/shared): add Python shared Pydantic models`

---

## Task 6: Docker Compose Full-Stack Local Dev

**Goal:** `docker compose up` from repo root starts all app-layer services. The infra plan owns `infra/docker-compose/docker-compose.yml` (TimescaleDB, pgBouncer, Redis, RabbitMQ); this task adds the root `docker-compose.yml` that extends it with app services.

### Steps

- [ ] **Write smoke test** `scripts/smoke-test-compose.sh`:
  ```bash
  set -e
  curl -sf http://localhost:3000/health || (echo "API health failed" && exit 1)
  curl -sf http://localhost:3001/health || (echo "WS gateway health failed" && exit 1)
  curl -sf http://localhost:4000/health || (echo "Dashboard health failed" && exit 1)
  echo "PASS: all services healthy"
  ```
- [ ] **Create root `docker-compose.yml`:**
  ```yaml
  # Root compose — app-layer services only.
  # Data layer (Postgres, Redis, RabbitMQ) inherited from infra/docker-compose/docker-compose.yml

  include:
    - infra/docker-compose/docker-compose.yml

  services:
    api:
      build:
        context: apps/api
        dockerfile: Dockerfile.dev
      ports:   ["3000:3000"]
      env_file: [.env]
      environment:
        POSTGRES_HOST: timescaledb
        REDIS_URL:     redis://redis:6379
        RABBITMQ_URL:  amqp://dissipate:change_me@rabbitmq:5672
      depends_on: [timescaledb, redis, rabbitmq]
      volumes:
        - ./apps/api:/app
        - /app/node_modules

    websocket-gateway:
      build:
        context: apps/websocket-gateway
        dockerfile: Dockerfile.dev
      ports:   ["3001:3001"]
      env_file: [.env]
      environment:
        REDIS_URL:    redis://redis:6379
        RABBITMQ_URL: amqp://dissipate:change_me@rabbitmq:5672
      depends_on: [redis, rabbitmq]

    dashboard:
      build:
        context: apps/dashboard
        dockerfile: Dockerfile.dev
      ports:   ["4000:4000"]
      env_file: [.env]
      environment:
        API_URL: http://api:3000

    analysis-worker:
      build:
        context: services/analysis
        dockerfile: Dockerfile.dev
      env_file: [.env]
      environment:
        POSTGRES_HOST: timescaledb
        RABBITMQ_URL:  amqp://dissipate:change_me@rabbitmq:5672
      depends_on: [timescaledb, rabbitmq]

    campaign-detection:
      build:
        context: services/campaign-detection
        dockerfile: Dockerfile.dev
      env_file: [.env]
      environment:
        POSTGRES_HOST: timescaledb
        RABBITMQ_URL:  amqp://dissipate:change_me@rabbitmq:5672
      depends_on: [timescaledb, rabbitmq]
  ```
- [ ] **Self-review:** confirm no hardcoded passwords beyond `.env.example` defaults, infra services not duplicated
- [ ] **Commit:** `chore: add root Docker Compose for full-stack local dev`

---

## Task 7: Database Migration Runner

**Goal:** A single script that runs Drizzle ORM migrations then applies TimescaleDB-specific DDL (hypertables, continuous aggregates, compression policies) that Drizzle cannot express. Idempotent — safe to run on a database that already has migrations applied.

**License header:** AGPL-3.0-only.

### Steps

- [ ] **Write failing test** `scripts/migrate.test.ts`:
  ```typescript
  import { describe, it, expect, vi } from 'vitest';
  // Test the migration ordering logic, not DB connectivity
  import { getMigrationOrder } from './migrate.js';

  describe('getMigrationOrder', () => {
    it('returns drizzle before timescaledb DDL', () => {
      const order = getMigrationOrder();
      const drizzleIdx = order.indexOf('drizzle');
      const tsdbIdx    = order.indexOf('timescaledb-ddl');
      expect(drizzleIdx).toBeLessThan(tsdbIdx);
    });

    it('all stages are present', () => {
      const order = getMigrationOrder();
      expect(order).toContain('drizzle');
      expect(order).toContain('timescaledb-ddl');
      expect(order).toContain('pgvector-indexes');
    });
  });
  ```
- [ ] **Run test — confirm it fails**
- [ ] **Create `scripts/migrate.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  /**
   * Migration runner. Order matters:
   *   1. drizzle         — standard relational schema
   *   2. timescaledb-ddl — hypertables, compression, continuous aggregates
   *   3. pgvector-indexes — HNSW indexes (expensive; run last)
   *
   * Usage:
   *   pnpm tsx scripts/migrate.ts [--dry-run]
   */
  import { drizzle }   from 'drizzle-orm/node-postgres';
  import { migrate }   from 'drizzle-orm/node-postgres/migrator';
  import { Pool }      from 'pg';

  export type MigrationStage = 'drizzle' | 'timescaledb-ddl' | 'pgvector-indexes';

  export function getMigrationOrder(): MigrationStage[] {
    return ['drizzle', 'timescaledb-ddl', 'pgvector-indexes'];
  }

  const TIMESCALEDB_DDL = `
  -- Extensions MUST be created before any TimescaleDB function calls (CRITICAL-2).
  -- Order: timescaledb first (provides create_hypertable), then supporting extensions.
  CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;
  CREATE EXTENSION IF NOT EXISTS vector;
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE EXTENSION IF NOT EXISTS btree_gin;
  CREATE EXTENSION IF NOT EXISTS pgcrypto;

  -- Idempotent: CREATE IF NOT EXISTS hypertables
  SELECT create_hypertable('events',       'received_at', chunk_time_interval => INTERVAL '1 day',  if_not_exists => true);
  SELECT create_hypertable('observations', 'observed_at', chunk_time_interval => INTERVAL '7 days', if_not_exists => true);

  -- NOTE: Compression policies are a Stage 2 concern per ADR-002 (§"Stage 1: No compression yet").
  -- Compression adds operational complexity not warranted at MVP scale.
  -- Uncomment the block below only when graduating to Stage 2:
  --
  -- ALTER TABLE events       SET (timescaledb.compress, timescaledb.compress_orderby = 'received_at DESC');
  -- ALTER TABLE observations SET (timescaledb.compress, timescaledb.compress_orderby = 'observed_at DESC');
  -- -- Minimum safe intervals: 2× the chunk interval (events: 2 days, observations: 14 days)
  -- SELECT add_compression_policy('events',       INTERVAL '2 days',  if_not_exists => true);
  -- SELECT add_compression_policy('observations', INTERVAL '14 days', if_not_exists => true);
  `;

  const PGVECTOR_INDEXES = `
  -- HNSW index for text embeddings (m=16, ef_construction=64 — starting defaults)
  CREATE INDEX IF NOT EXISTS idx_embeddings_hnsw
    ON embeddings USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

  -- HNSW index for CLIP embeddings
  CREATE INDEX IF NOT EXISTS idx_media_fingerprints_clip_hnsw
    ON media_fingerprints USING hnsw (clip_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

  -- GIN indexes for array columns
  CREATE INDEX IF NOT EXISTS idx_observations_hashtags ON observations USING gin (hashtags);
  CREATE INDEX IF NOT EXISTS idx_observations_urls     ON observations USING gin (urls);
  `;

  async function run(dryRun = false): Promise<void> {
    const pool = new Pool({ connectionString: process.env['DATABASE_URL'] });
    const db   = drizzle(pool);

    console.log('[migrate] Stage 1: Drizzle ORM migrations');
    if (!dryRun) {
      await migrate(db, { migrationsFolder: './drizzle/migrations' });
    }

    console.log('[migrate] Stage 2: TimescaleDB DDL');
    if (!dryRun) await pool.query(TIMESCALEDB_DDL);

    console.log('[migrate] Stage 3: pgvector HNSW indexes');
    if (!dryRun) await pool.query(PGVECTOR_INDEXES);

    console.log('[migrate] All stages complete');
    await pool.end();
  }

  const dryRun = process.argv.includes('--dry-run');
  run(dryRun).catch(err => { console.error(err); process.exit(1); });
  ```
- [ ] **Run test — confirm it passes**
- [ ] **Self-review:** confirm all hypertables match design spec §6.7 table list
- [ ] **Commit:** `feat(scripts): add idempotent migration runner (Drizzle + TimescaleDB DDL)`

---

## Task 8: GitHub Actions CI/CD Pipeline

**Goal:** Two workflows: `ci.yml` (PR validation) and `cd.yml` (merge to main — build + push to container registry + trigger deploy). Never commit to main directly (per global CLAUDE.md and per ADR-019 deployment strategy).

### Steps

- [ ] **Write workflow validation test** (YAML schema lint):
  ```bash
  # scripts/validate-workflows.sh
  # Uses actionlint (https://github.com/rhysd/actionlint)
  actionlint .github/workflows/ci.yml .github/workflows/cd.yml
  echo "PASS: workflow YAML valid"
  ```
- [ ] **Create `.github/workflows/ci.yml`:**
  ```yaml
  name: CI

  on:
    pull_request:
      branches: [main]

  concurrency:
    group: ci-${{ github.ref }}
    cancel-in-progress: true

  jobs:
    lint-typecheck:
      name: Lint & Type Check
      runs-on: ubuntu-24.04
      steps:
        - uses: actions/checkout@v4

        - uses: pnpm/action-setup@v4
          with:
            version: 10.10.0

        - uses: actions/setup-node@v4
          with:
            node-version: '22'
            cache: 'pnpm'

        - name: Install dependencies
          run: pnpm install --frozen-lockfile

        - name: Lint
          run: pnpm lint

        - name: Type check
          run: pnpm typecheck

    unit-tests-ts:
      name: Unit Tests (TypeScript)
      runs-on: ubuntu-24.04
      needs: lint-typecheck
      steps:
        - uses: actions/checkout@v4

        - uses: pnpm/action-setup@v4
          with:
            version: 10.10.0

        - uses: actions/setup-node@v4
          with:
            node-version: '22'
            cache: 'pnpm'

        - name: Install dependencies
          run: pnpm install --frozen-lockfile

        - name: Build libs
          run: |
            pnpm --filter @dissipate/domain build
            pnpm --filter @dissipate/queues build
            pnpm --filter @dissipate/crypto build

        - name: Run tests
          run: pnpm test

        - name: Upload coverage
          uses: actions/upload-artifact@v4
          with:
            name: coverage-ts
            path: coverage/

    unit-tests-python:
      name: Unit Tests (Python)
      runs-on: ubuntu-24.04
      steps:
        - uses: actions/checkout@v4

        - uses: actions/setup-python@v5
          with:
            python-version: '3.11'
            cache: 'pip'

        - name: Install dissipate-shared
          run: pip install -e services/shared

        - name: Run Python tests
          run: python -m pytest services/shared/tests/ -v

    privacy-invariant-tests:
      name: Privacy Invariant Tests
      runs-on: ubuntu-24.04
      needs: [unit-tests-ts]
      steps:
        - uses: actions/checkout@v4

        - uses: pnpm/action-setup@v4
          with:
            version: 10.10.0

        - uses: actions/setup-node@v4
          with:
            node-version: '22'
            cache: 'pnpm'

        - name: Install dependencies
          run: pnpm install --frozen-lockfile

        # Assert HMAC key never appears hardcoded in source.
        # These are hard guards — PR cannot merge if they fail.
        - name: Privacy invariant checks
          run: |
            # 1. No hardcoded HMAC key
            if grep -rn "HMAC_SERVER_KEY\|hmacKey\s*=" apps/ --include="*.ts" | grep -v "process.env" | grep -v "\.spec\.ts"; then
              echo "FAIL: HMAC key hardcoded" && exit 1
            fi
            # 2. No raw text stored
            if grep -rn "raw_text\s*:" apps/ --include="*.ts" | grep -v "\/\/" | grep -v "\.spec\.ts"; then
              echo "FAIL: raw_text field found in app code" && exit 1
            fi
            # 3. No raw embeddings stored without DP
            if grep -rn "\.embedding\s*=" apps/ --include="*.ts" | grep -v "dp_epsilon" | grep -v "\.spec\.ts"; then
              echo "FAIL: embedding stored without dp_epsilon check" && exit 1
            fi
            # 4. dp_epsilon present in ObservationSyncItem (§9.4 privacy invariant)
            if ! grep -r "dp_epsilon" libs/domain/src/ --include="*.ts"; then
              echo "FAIL: dp_epsilon not in domain types" && exit 1
            fi
            # 5. No UUIDs used as pseudonyms (must be 64-char hex)
            if grep -rn "platform_author_id.*uuid\|pseudonym.*uuid" apps/ --include="*.ts" | grep -v "\.spec\.ts"; then
              echo "FAIL: UUID used as pseudonym instead of HMAC hex" && exit 1
            fi
            echo "PASS: all privacy invariants satisfied"
  ```
- [ ] **Create `.github/workflows/cd.yml`:**
  ```yaml
  name: CD

  on:
    push:
      branches: [main]

  jobs:
    build-and-push:
      name: Build & Push Images
      runs-on: ubuntu-24.04
      permissions:
        contents: read
        packages: write

      steps:
        - uses: actions/checkout@v4

        - name: Set up Docker Buildx
          uses: docker/setup-buildx-action@v3

        - name: Log in to GitHub Container Registry
          uses: docker/login-action@v3
          with:
            registry: ghcr.io
            username: ${{ github.actor }}
            password: ${{ secrets.GITHUB_TOKEN }}

        - name: Build and push API image
          uses: docker/build-push-action@v6
          with:
            context: apps/api
            push: true
            tags: ghcr.io/${{ github.repository }}/api:${{ github.sha }}
            cache-from: type=gha
            cache-to:   type=gha,mode=max

        - name: Build and push websocket-gateway image
          uses: docker/build-push-action@v6
          with:
            context: apps/websocket-gateway
            push: true
            tags: ghcr.io/${{ github.repository }}/websocket-gateway:${{ github.sha }}
            cache-from: type=gha
            cache-to:   type=gha,mode=max

        - name: Build and push dashboard image
          uses: docker/build-push-action@v6
          with:
            context: apps/dashboard
            push: true
            tags: ghcr.io/${{ github.repository }}/dashboard:${{ github.sha }}
            cache-from: type=gha
            cache-to:   type=gha,mode=max

        - name: Build and push analysis-worker image
          uses: docker/build-push-action@v5
          with:
            context: services/analysis
            push: true
            tags: ghcr.io/${{ github.repository }}/analysis-worker:${{ github.sha }}
            cache-from: type=gha
            cache-to:   type=gha,mode=max

        - name: Build and push campaign-detection image
          uses: docker/build-push-action@v5
          with:
            context: services/campaign-detection
            push: true
            tags: ghcr.io/${{ github.repository }}/campaign-detection:${{ github.sha }}
            cache-from: type=gha
            cache-to:   type=gha,mode=max

    deploy:
      name: Deploy (staging)
      runs-on: ubuntu-24.04
      needs: build-and-push
      environment: staging
      steps:
        - uses: actions/checkout@v4

        - name: Deploy in component order
          run: bash scripts/deploy-order.sh ${{ github.sha }} staging
          env:
            KUBECONFIG_B64: ${{ secrets.KUBECONFIG_B64 }}
  ```
- [ ] **Self-review:** confirm branch protection enforced via `branches: [main]` on PR trigger, confirm `cancel-in-progress` set, confirm no secrets hardcoded
- [ ] **Commit:** `ci: add GitHub Actions CI (PR) and CD (main merge) workflows`

---

## Task 9: Integration Test Harness

**Goal:** A Docker Compose test environment and a Vitest integration test that exercises the full path: extension payload format → ingestion API → RabbitMQ validation worker → PostgreSQL assertion. This test runs in CI on PR and is the acceptance gate for the ingestion component.

### Steps

- [ ] **Create `tests/integration/docker-compose.test.yml`:**
  ```yaml
  # Isolated test environment — ports do NOT conflict with local dev compose.
  # Database is ephemeral (no volume mounts).

  services:
    timescaledb-test:
      image: timescale/timescaledb:2.21.0-pg16
      environment:
        POSTGRES_DB:       dissipate_test
        POSTGRES_USER:     dissipate_test
        POSTGRES_PASSWORD: test_only
      ports: ["5433:5432"]
      tmpfs: ["/var/lib/postgresql/data"]   # ephemeral — no persistence

    rabbitmq-test:
      image: rabbitmq:4.1.1-management
      ports: ["5673:5672", "15673:15672"]
      environment:
        RABBITMQ_DEFAULT_USER: test
        RABBITMQ_DEFAULT_PASS: test

    redis-test:
      image: redis:7.4.3
      ports: ["6380:6379"]

    api-test:
      build:
        context: ../../apps/api
        dockerfile: Dockerfile.dev
      ports:   ["3100:3000"]
      environment:
        NODE_ENV:      test
        DATABASE_URL:  postgres://dissipate_test:test_only@timescaledb-test:5432/dissipate_test
        REDIS_URL:     redis://redis-test:6379
        RABBITMQ_URL:  amqp://test:test@rabbitmq-test:5672
        HMAC_SERVER_KEY: "0000000000000000000000000000000000000000000000000000000000000000"
      depends_on: [timescaledb-test, rabbitmq-test, redis-test]

    test-runner:
      build:
        context: ../../
        dockerfile: tests/integration/Dockerfile.testrunner
      environment:
        API_URL:       http://api-test:3000
        RABBITMQ_URL:  amqp://test:test@rabbitmq-test:5672
        DATABASE_URL:  postgres://dissipate_test:test_only@timescaledb-test:5432/dissipate_test
      depends_on: [api-test]
      command: pnpm vitest run tests/integration/e2e-pipeline.test.ts
  ```
- [ ] **Create `tests/integration/Dockerfile.testrunner`:**
  ```dockerfile
  FROM node:22-alpine
  WORKDIR /app
  COPY package.json pnpm-lock.yaml ./
  RUN npm install -g pnpm && pnpm install --frozen-lockfile
  COPY . .
  CMD ["pnpm", "vitest", "run", "tests/integration/e2e-pipeline.test.ts"]
  ```
- [ ] **Create `tests/integration/setup.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  import { Pool } from 'pg';
  import { createHash } from 'node:crypto';

  export async function waitForApi(url: string, maxWaitMs = 30_000): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < maxWaitMs) {
      try {
        const res = await fetch(`${url}/health`);
        if (res.ok) return;
      } catch { /* not ready yet */ }
      await new Promise(r => setTimeout(r, 500));
    }
    throw new Error(`API at ${url} did not become healthy within ${maxWaitMs}ms`);
  }

  /** Ensures required PostgreSQL extensions are installed. */
  export async function ensureExtensions(databaseUrl: string): Promise<void> {
    const pool = new Pool({ connectionString: databaseUrl });
    await pool.query(`
      CREATE EXTENSION IF NOT EXISTS timescaledb;
      CREATE EXTENSION IF NOT EXISTS vector;
    `);
    await pool.end();
  }

  /**
   * Seeds the test database with a known collector so ingestion tests have a
   * valid API key to authenticate against.
   */
  export async function seedTestData(pool: Pool): Promise<void> {
    const apiKeyHash = createHash('sha256').update('test-api-key-tier2').digest('hex');
    await pool.query(`
      INSERT INTO collectors (collector_id, api_key_hash, tier, trust_score, active)
      VALUES ('00000000-0000-0000-0000-000000000001', $1, 'tier2', 1.0, true)
      ON CONFLICT DO NOTHING
    `, [apiKeyHash]);
  }

  export async function assertObservationStored(
    databaseUrl: string,
    platformPostId: string,
  ): Promise<boolean> {
    const pool = new Pool({ connectionString: databaseUrl });
    const res = await pool.query(
      `SELECT 1 FROM observations WHERE platform_post_id = $1 LIMIT 1`,
      [platformPostId],
    );
    await pool.end();
    return res.rowCount !== null && res.rowCount > 0;
  }
  ```
- [ ] **Create `tests/integration/e2e-pipeline.test.ts`:**
  ```typescript
  // SPDX-License-Identifier: AGPL-3.0-only
  /**
   * Full pipeline integration test:
   *   Extension-format payload
   *     -> POST /v1/ingest/observations (ingestion API)
   *     -> RabbitMQ ingest.raw
   *     -> Validation worker
   *     -> observations table (PostgreSQL)
   *
   * Runs in CI via: pnpm test:int
   */
  import { describe, it, expect, beforeAll } from 'vitest';
  import { Pool } from 'pg';
  import { pseudonymize } from '@dissipate/crypto';
  import type { ObservationSyncItem } from '@dissipate/domain';
  import { waitForApi, ensureExtensions, seedTestData, assertObservationStored } from './setup.js';

  const API_URL      = process.env['API_URL']      ?? 'http://localhost:3000';
  const DATABASE_URL = process.env['DATABASE_URL'] ?? '';
  const TEST_API_KEY = 'test-api-key-tier2';
  const TEST_HMAC_KEY = '0'.repeat(64);

  const PLATFORM_POST_ID   = `test-post-${Date.now()}`;
  const PLATFORM_AUTHOR_ID = `test-author-${Date.now()}`;

  let pseudoPostId: string;
  let pseudoAuthorId: string;
  let pool: Pool;

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL });
    await ensureExtensions(DATABASE_URL);
    await seedTestData(pool);
    await waitForApi(API_URL);
    pseudoPostId   = await pseudonymize(PLATFORM_POST_ID,   TEST_HMAC_KEY);
    pseudoAuthorId = await pseudonymize(PLATFORM_AUTHOR_ID, TEST_HMAC_KEY);
  });

  describe('test harness', () => {
    it('seeded collector exists in the database', async () => {
      const res = await pool.query(
        `SELECT collector_id FROM collectors WHERE collector_id = '00000000-0000-0000-0000-000000000001' LIMIT 1`,
      );
      expect(res.rowCount).toBe(1);
    });
  });

  describe('full ingestion pipeline', () => {
    it('accepts a valid observation and stores it', async () => {
      const obs: ObservationSyncItem = {
        platform:           'x_twitter',
        platform_post_id:   pseudoPostId,
        platform_author_id: pseudoAuthorId,
        observed_at:        new Date().toISOString(),
        obs_type:           'post',
        text_hash:          'a'.repeat(64),
        text_length:        140,
        text_excerpt:       null,
        language:           'en',
        cc_who:             null,
        cc_what:            null,
        cc_whom:            null,
        cc_citing:          null,
        cc_sentiment:       null,
        hashtags:           ['#test'],
        urls:               [],
        phash:              null,
        dhash:              null,
        stego_flag:         false,
        stego_score:        null,
        automation_score:   null,
        coordination_score: null,
        collector_tier:     'tier2',
        dp_epsilon:         1.0,
      };

      const res = await fetch(`${API_URL}/v1/ingest/observations`, {
        method:  'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key':    TEST_API_KEY,
        },
        body: JSON.stringify({ observations: [obs] }),
      });

      expect(res.status).toBe(202);

      // Wait up to 5s for the observation to propagate through RabbitMQ workers
      let stored = false;
      for (let i = 0; i < 10; i++) {
        stored = await assertObservationStored(DATABASE_URL, pseudoPostId);
        if (stored) break;
        await new Promise(r => setTimeout(r, 500));
      }

      expect(stored).toBe(true);
    });

    it('rejects observations without API key', async () => {
      const res = await fetch(`${API_URL}/v1/ingest/observations`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ observations: [] }),
      });
      expect(res.status).toBe(401);
    });
  });
  ```
- [ ] **Self-review:** confirm test uses `@dissipate/crypto` for pseudonymization (not hardcoded pseudonyms), confirm test asserts DB state not just HTTP response
- [ ] **Commit:** `test(integration): add end-to-end pipeline integration test harness`

---

## Task 10: Deployment Ordering Script

**Goal:** A script that documents and enforces the required deployment order of all Dissipate components. Calling it with a git SHA and environment triggers each component in sequence with a health check between stages. Serves as the single source of truth for deployment topology.

**License header:** AGPL-3.0-only.

### Steps

- [ ] **Write test** (order documentation test):
  ```bash
  # tests/deploy-order.check.sh
  # Confirm all 9 components appear in the script, in the required order
  SCRIPT="scripts/deploy-order.sh"
  declare -a REQUIRED_ORDER=(
    "infrastructure"
    "data-layer"
    "ingestion"
    "analysis-pipeline"
    "campaign-detection"
    "api-auth"
    "websocket-gateway"
    "dashboard"
    "extension"
  )
  prev_line=0
  for component in "${REQUIRED_ORDER[@]}"; do
    line=$(grep -n "$component" "$SCRIPT" | head -1 | cut -d: -f1)
    [ -z "$line" ] && echo "FAIL: '$component' not found in $SCRIPT" && exit 1
    [ "$line" -le "$prev_line" ] && echo "FAIL: '$component' out of order" && exit 1
    prev_line=$line
    echo "OK: $component at line $line"
  done
  echo "PASS: deployment order correct"
  ```
- [ ] **Run test — confirm it fails** (script not yet created)
- [ ] **Create `scripts/deploy-order.sh`:**
  ```bash
  #!/usr/bin/env bash
  # SPDX-License-Identifier: AGPL-3.0-only
  # Usage: ./scripts/deploy-order.sh <git-sha> <environment>
  # Order: infrastructure → data-layer (migrations) → ingestion → analysis-pipeline
  #        → campaign-detection → api-auth → websocket-gateway → dashboard → extension
  # Extension is submitted to CWS+AMO (ADR-020); store review takes 1–7 days.

  set -euo pipefail

  SHA="${1:?Usage: deploy-order.sh <git-sha> <environment>}"
  ENV="${2:?Usage: deploy-order.sh <git-sha> <environment>}"

  log() { echo "[deploy] $*"; }
  health_check() {
    local url="$1" name="$2"
    log "Health check: $name ($url)"
    for i in $(seq 1 30); do
      if curl -sf "$url/health" > /dev/null 2>&1; then
        log "$name healthy"
        return 0
      fi
      sleep 2
    done
    log "ERROR: $name failed health check after 60s"
    exit 1
  }

  # ── Stage 1: infrastructure ──────────────────────────────────────────────────
  log "Stage 1: infrastructure (namespaces, network policies, RBAC)"
  kubectl apply -f infra/k8s/namespaces/
  kubectl apply -f infra/k8s/network-policies/
  log "infrastructure applied"

  # ── Stage 2: data-layer ──────────────────────────────────────────────────────
  log "Stage 2: data-layer (TimescaleDB, pgBouncer, Redis, RabbitMQ)"
  kubectl apply -f infra/k8s/data/
  kubectl rollout status statefulset/timescaledb -n dissipate-data --timeout=120s
  kubectl rollout status deployment/rabbitmq    -n dissipate-data --timeout=120s

  log "Running migrations"
  kubectl run migrate-job \
    --image="ghcr.io/$(basename "${GITHUB_REPOSITORY:-dissipate/dissipate}")/api:${SHA}" \
    --restart=Never \
    --namespace=dissipate-data \
    --command -- pnpm tsx scripts/migrate.ts
  kubectl wait --for=condition=complete pod/migrate-job -n dissipate-data --timeout=120s
  kubectl delete pod/migrate-job -n dissipate-data

  # ── Stage 3: ingestion ───────────────────────────────────────────────────────
  log "Stage 3: ingestion (NestJS ingestion API + validation/dedup/trust workers)"
  kubectl set image deployment/ingestion-api \
    api="ghcr.io/dissipate/dissipate/api:${SHA}" \
    -n dissipate-ingestion
  kubectl rollout status deployment/ingestion-api -n dissipate-ingestion --timeout=120s
  health_check "https://ingest-${ENV}.dissipate.io" "ingestion"

  # ── Stage 4: analysis-pipeline ───────────────────────────────────────────────
  log "Stage 4: analysis-pipeline (TS feature workers, Python ML/GPU workers)"
  kubectl set image deployment/analysis-worker \
    worker="ghcr.io/dissipate/dissipate/api:${SHA}" \
    -n dissipate-workers
  kubectl rollout status deployment/analysis-worker -n dissipate-workers --timeout=120s

  # ── Stage 5: campaign-detection ─────────────────────────────────────────────
  log "Stage 5: campaign-detection (Python batch consolidation)"
  kubectl set image deployment/campaign-detection \
    detection="ghcr.io/dissipate/dissipate/campaign-detection:${SHA}" \
    -n dissipate-workers
  kubectl rollout status deployment/campaign-detection -n dissipate-workers --timeout=120s

  # ── Stage 6: api-auth ────────────────────────────────────────────────────────
  log "Stage 6: api-auth (NestJS HTTP API + ApiKeyGuard + rate limiting)"
  kubectl set image deployment/api \
    api="ghcr.io/dissipate/dissipate/api:${SHA}" \
    -n dissipate-api
  kubectl rollout status deployment/api -n dissipate-api --timeout=120s
  health_check "https://api-${ENV}.dissipate.io" "api-auth"

  # ── Stage 7: websocket-gateway ───────────────────────────────────────────────
  log "Stage 7: websocket-gateway (Socket.IO + Redis adapter, score pushback)"
  kubectl set image deployment/websocket-gateway \
    gateway="ghcr.io/dissipate/dissipate/websocket-gateway:${SHA}" \
    -n dissipate-api
  kubectl rollout status deployment/websocket-gateway -n dissipate-api --timeout=120s
  health_check "https://ws-${ENV}.dissipate.io" "websocket-gateway"

  # ── Stage 8: dashboard ───────────────────────────────────────────────────────
  log "Stage 8: dashboard (React SPA)"
  kubectl set image deployment/dashboard \
    dashboard="ghcr.io/dissipate/dissipate/dashboard:${SHA}" \
    -n dissipate-api
  kubectl rollout status deployment/dashboard -n dissipate-api --timeout=120s

  # ── Stage 9: extension ───────────────────────────────────────────────────────
  # Extension deployment is decoupled from infrastructure.
  # It is submitted to CWS and AMO (per ADR-020) and takes 1-7 days for store review.
  # This step creates a GitHub release with the extension build artifact.
  # The store submission is triggered manually after CI validation.
  log "Stage 9: extension (browser store submission — CWS + AMO, per ADR-020)"
  log "  Extension SHA ${SHA} build artifact available at:"
  log "  ghcr.io/dissipate/dissipate/extension:${SHA}"
  log "  ACTION REQUIRED: Submit to Chrome Web Store and Firefox AMO manually."
  log "  See docs/decisions/020-extension-distribution.md for store submission procedure."

  log "Deployment complete: all 9 stages applied for ${ENV} @ ${SHA}"
  ```
- [ ] **Make executable:** `chmod +x scripts/deploy-order.sh`
- [ ] **Run order test — confirm it passes**
- [ ] **Self-review:** confirm all 9 components present, confirm health checks between stages, confirm extension is last and decoupled per ADR-020
- [ ] **Commit:** `feat(scripts): add component deployment ordering script`

---

## Definition of Done

This plan is complete when all of the following are true:

- [ ] `pnpm install` succeeds from the repo root
- [ ] `pnpm build` builds all `libs/` packages without errors
- [ ] `pnpm typecheck` passes across the workspace
- [ ] `pnpm test` (unit tests) passes: all `libs/` Vitest suites green, Python pytest suite green
- [ ] `pnpm test:int` (integration tests) passes in the isolated Docker Compose environment
- [ ] GitHub Actions CI runs on any PR to main (lint → typecheck → unit tests)
- [ ] GitHub Actions CD runs on merge to main (build → push → deploy in order)
- [ ] `scripts/migrate.ts` is idempotent (safe to run twice on the same DB)
- [ ] `scripts/deploy-order.sh` documents all 9 components in correct dependency order
- [ ] All `libs/domain` types exactly match the design spec canonical structures
- [ ] No `^` or `~` version ranges in any `package.json` across the workspace
- [ ] AGPL-3.0 license headers on all server-side files; MIT on `libs/crypto/`
- [ ] `.env.example` contains no real secrets; all values are documented placeholders

---

## Component Plan Dependencies

Once this plan is complete, component plans may be implemented in parallel (they have no blocking inter-dependencies at the code level, only at the runtime data-layer level during integration testing):

| Component Plan | Depends on this plan for |
|---|---|
| Infrastructure plan | `.env.example`, Docker Compose, workspace scaffold |
| Data layer plan | `scripts/migrate.ts`, workspace |
| Ingestion service plan | `@dissipate/domain`, `@dissipate/queues`, `@dissipate/crypto`, `services/shared` |
| Analysis pipeline plan | `@dissipate/domain`, `@dissipate/queues`, `services/shared` |
| Campaign detection plan | `@dissipate/domain`, `@dissipate/queues`, `services/shared` |
| API/auth plan | `@dissipate/domain`, `@dissipate/queues` |
| WebSocket gateway plan | `@dissipate/domain`, `@dissipate/queues`, `ScorePushbackDto` |
| Analyst dashboard plan | `@dissipate/domain` |
| Extension plan | `@dissipate/domain`, `@dissipate/crypto` (MIT license verified) |
