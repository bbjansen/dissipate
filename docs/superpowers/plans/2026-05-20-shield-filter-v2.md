# Shield Filter v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the feed filter engine to real bot/coordination scores from local SQLite, add missing rule types (coordination_score, identical_posts, repost), record an audit trail for Shield Insights, and build a score enrichment pipeline so Tier 2/3 users get server-enhanced detection.

**Architecture:** The feed filter engine (`feed-filter.ts`) gains three new rule types and an async evaluation path. `bootstrap.ts` gets an async `extractFields` that messages the service worker for SQLite lookups (bot scores, coordination scores, identical post counts). A new `shield-audit.ts` module manages a local SQLite `filter_audit` table for audit events. A new `shield-score-sync.ts` module periodically pulls enriched account scores from the server (Tier 2/3) and upserts them into the local `accounts` table. The API side gains two endpoints on the existing Shield controller: one for pulling enriched scores and one for batch audit event upload.

**Assumptions:** The existing Shield module, wa-sqlite store, local repos, and JWT auth are all functional. The `accounts` table on the server already has `automation_score` and `coordination_score` columns.

**Tech Stack:** TypeScript (extension + NestJS API), wa-sqlite (local DB via `LocalSQLiteStore`), Drizzle ORM (server-side schema).

**Spec:** `docs/superpowers/specs/2026-05-20-shield-filter-v2-design.md`

---

## File Structure

### Extension (modify)

```
extension/src/content-scripts/feed-filter.ts        # Add rule types, async evaluateRules, evaluateRulesDetailed
extension/src/content-scripts/bootstrap.ts           # Async extractFields, audit logging in applyFilters
extension/src/background/service-worker.ts           # New message handlers
```

### Extension (create)

```
extension/src/background/shield-audit.ts             # SQLite audit table, insert, query functions
extension/src/background/shield-score-sync.ts        # Periodic score pull (Tier 2/3), upsert to local accounts
```

### API (modify)

```
apps/api/src/app/modules/shield/shield.controller.ts # Add account-scores and audit endpoints
apps/api/src/app/modules/shield/shield.module.ts     # Register new repository
```

### API (create)

```
apps/api/src/app/modules/shield/shield-audit.repository.ts  # Score query + audit insert methods
apps/api/src/app/modules/shield/dto/shield-audit.dto.ts      # DTOs for audit and score endpoints
```

### Database (create)

```
infrastructure/database/schema/shield-audit-events.schema.ts  # Server-side audit events table
```

### Tests

```
extension/src/__tests__/feed-filter.test.ts          # Unit tests for new rule types + async evaluation
extension/src/__tests__/shield-audit.test.ts          # Unit tests for audit insert/query
```

---

## Task 1: Server-Side Schema -- shield_audit_events Table

**Files:**

- Create: `infrastructure/database/schema/shield-audit-events.schema.ts`
- Modify: `infrastructure/database/schema/index.ts`

This is a dependency for the API endpoints and has no extension dependencies. Do it first.

- [ ] **Step 1: Create the Drizzle schema**

Create `infrastructure/database/schema/shield-audit-events.schema.ts`:

```typescript
import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const shieldAuditEvents = pgTable(
  'shield_audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    user_id: uuid('user_id').notNull(),
    post_id_hash: text('post_id_hash').notNull(),
    rule_id: text('rule_id').notNull(),
    rule_type: text('rule_type').notNull(),
    action: text('action').notNull(),
    matched_value: text('matched_value'),
    created_at: timestamp('created_at', { withTimezone: true }).notNull(),
    received_at: timestamp('received_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => ({
    userCreatedIdx: index('idx_shield_audit_user_created').on(table.user_id, table.created_at),
    ruleTypeIdx: index('idx_shield_audit_rule_type').on(table.rule_type, table.created_at),
    createdAtIdx: index('idx_shield_audit_created_at').on(table.created_at),
  })
);
```

- [ ] **Step 2: Export from barrel**

Add to `infrastructure/database/schema/index.ts`:

```typescript
export { shieldAuditEvents } from './shield-audit-events.schema';
```

- [ ] **Step 3: Verify compilation**

```bash
cd /Users/bob.jansen/projects/dissipate && npx tsc --noEmit --project infrastructure/database/tsconfig.json
```

If no tsconfig exists at that path, verify via the root or API tsconfig that the schema compiles without errors.

- [ ] **Step 4: Commit**

```
feat(schema): add shield_audit_events table for filter audit trail
```

---

## Task 2: API Endpoints -- Account Scores + Audit Batch

**Files:**

- Create: `apps/api/src/app/modules/shield/dto/shield-audit.dto.ts`
- Create: `apps/api/src/app/modules/shield/shield-audit.repository.ts`
- Modify: `apps/api/src/app/modules/shield/shield.controller.ts`
- Modify: `apps/api/src/app/modules/shield/shield.module.ts`

**Depends on:** Task 1 (schema exists).

- [ ] **Step 1: Create DTOs**

Create `apps/api/src/app/modules/shield/dto/shield-audit.dto.ts`:

```typescript
import {
  IsString,
  IsArray,
  IsOptional,
  IsISO8601,
  ValidateNested,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ShieldAuditEventDto {
  @IsString()
  post_id_hash!: string;

  @IsString()
  rule_id!: string;

  @IsString()
  rule_type!: string;

  @IsString()
  action!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  matched_value?: string;

  @IsISO8601()
  created_at!: string;
}

export class BatchShieldAuditDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShieldAuditEventDto)
  events!: ShieldAuditEventDto[];
}

export class AccountScoreQueryDto {
  @IsOptional()
  @IsISO8601()
  since?: string;

  @IsOptional()
  @IsString()
  cursor?: string;
}

export interface AccountScoreItem {
  author_id_hash: string;
  automation_score: number | null;
  coordination_score: number | null;
  updated_at: string;
}

export interface AccountScoresResponse {
  accounts: AccountScoreItem[];
  cursor: string | null;
}
```

- [ ] **Step 2: Create shield audit repository**

Create `apps/api/src/app/modules/shield/shield-audit.repository.ts`:

```typescript
import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';
import { shieldAuditEvents } from '../../../../../../infrastructure/database/schema/shield-audit-events.schema';
import type { AccountScoreItem, ShieldAuditEventDto } from './dto/shield-audit.dto';

@Injectable()
export class ShieldAuditRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  /**
   * Batch insert audit events from the extension.
   * Returns the number of inserted rows.
   */
  async insertAuditEvents(userId: string, events: ShieldAuditEventDto[]): Promise<number> {
    if (events.length === 0) return 0;

    const values = events.map((e) => ({
      user_id: userId,
      post_id_hash: e.post_id_hash,
      rule_id: e.rule_id,
      rule_type: e.rule_type,
      action: e.action,
      matched_value: e.matched_value ?? null,
      created_at: new Date(e.created_at),
    }));

    await this.db.insert(shieldAuditEvents).values(values);
    return values.length;
  }

  /**
   * Get enriched account scores updated since a given timestamp.
   * Returns up to 500 accounts, paginated via cursor (the platform_author_id
   * of the last returned row). Accounts without any score are excluded.
   */
  async getScoresSince(
    since: string,
    cursor: string | null,
    limit = 500
  ): Promise<{ accounts: AccountScoreItem[]; cursor: string | null }> {
    const sinceDate = new Date(since);

    const cursorClause = cursor ? sql`AND a.platform_author_id > ${cursor}` : sql``;

    const result = await this.db.execute(sql`
      SELECT
        a.platform_author_id AS author_id_hash,
        a.automation_score,
        a.coordination_score,
        a.updated_at
      FROM accounts a
      WHERE a.updated_at > ${sinceDate}
        AND (a.automation_score IS NOT NULL OR a.coordination_score IS NOT NULL)
        ${cursorClause}
      ORDER BY a.platform_author_id ASC
      LIMIT ${limit}
    `);

    const rows: AccountScoreItem[] = (result.rows ?? []).map((row: any) => ({
      author_id_hash: row.author_id_hash,
      automation_score: row.automation_score != null ? Number(row.automation_score) : null,
      coordination_score: row.coordination_score != null ? Number(row.coordination_score) : null,
      updated_at: new Date(row.updated_at).toISOString(),
    }));

    const nextCursor = rows.length === limit ? rows[rows.length - 1]!.author_id_hash : null;

    return { accounts: rows, cursor: nextCursor };
  }
}
```

- [ ] **Step 3: Add endpoints to ShieldController**

Add two new endpoints to `apps/api/src/app/modules/shield/shield.controller.ts`:

1. Import the new repository and DTOs at the top:

```typescript
import { ShieldAuditRepository } from './shield-audit.repository';
import { BatchShieldAuditDto } from './dto/shield-audit.dto';
import type { AccountScoresResponse } from './dto/shield-audit.dto';
```

2. Add `ShieldAuditRepository` to the constructor:

```typescript
constructor(
  private readonly dispatcher: GraphSyncDispatcher,
  private readonly ingestion: GraphSyncIngestion,
  private readonly graphRepo: GraphRepository,
  private readonly auditRepo: ShieldAuditRepository,
) {}
```

3. Add the `GET /v1/shield/account-scores` endpoint:

```typescript
/**
 * GET /v1/shield/account-scores?since=ISO8601&cursor=xxx
 * Pull enriched account scores since the given timestamp.
 * Requires JWT auth and tier 2+.
 */
@Get('account-scores')
async getAccountScores(
  @Req() req: any,
): Promise<AccountScoresResponse> {
  const since = (req.query.since as string) ?? new Date(0).toISOString();
  const cursor = (req.query.cursor as string) ?? null;
  return this.auditRepo.getScoresSince(since, cursor);
}
```

4. Add the `POST /v1/shield/audit` endpoint:

```typescript
/**
 * POST /v1/shield/audit
 * Batch upload pseudonymized audit events from the extension.
 * Requires JWT auth and tier 2+.
 */
@Post('audit')
@HttpCode(HttpStatus.CREATED)
async submitAuditEvents(
  @Body() dto: BatchShieldAuditDto,
  @Req() req: any,
): Promise<{ inserted: number }> {
  const userId = req.user.sub ?? req.user.id;
  const inserted = await this.auditRepo.insertAuditEvents(userId, dto.events);
  return { inserted };
}
```

- [ ] **Step 4: Register in module**

Update `apps/api/src/app/modules/shield/shield.module.ts`:

```typescript
import { ShieldAuditRepository } from './shield-audit.repository';

@Module({
  imports: [CollectorAuthModule],
  controllers: [ShieldController],
  providers: [GraphSyncDispatcher, GraphSyncIngestion, GraphRepository, ShieldAuditRepository],
  exports: [GraphRepository],
})
export class ShieldModule {}
```

- [ ] **Step 5: Verify compilation**

```bash
cd /Users/bob.jansen/projects/dissipate && npx tsc --noEmit --project apps/api/tsconfig.json
```

Fix any import path or type issues.

- [ ] **Step 6: Commit**

```
feat(shield): add account-scores and audit batch API endpoints
```

---

## Task 3: Feed Filter Engine -- New Rule Types + Async Evaluation

**Files:**

- Modify: `extension/src/content-scripts/feed-filter.ts`

**Depends on:** Nothing (pure logic, no I/O).

- [ ] **Step 1: Extend ObservationFields interface**

Add two new fields to the `ObservationFields` interface in `feed-filter.ts`:

```typescript
export interface ObservationFields {
  // ... existing fields unchanged ...
  rawText: string | null;
  botScore: number | null;
  accountCreationDate: string | null;
  sourceApp: string | null;
  location: string | null;
  followers: number | null;
  following: number | null;
  hasUrl: boolean;
  hasMedia: boolean;
  likes: number;
  reposts: number;
  views: number;
  hashtags: string[];
  obsType: string | null;
  language: string | null;
  possiblySensitive: boolean;
  platform: string | null;
  // NEW:
  coordinationScore: number | null;
  identicalPostCount: number | null;
}
```

- [ ] **Step 2: Add new matchesRule cases**

Add three new cases to the `matchesRule` switch, before the `default` case:

```typescript
case 'coordination_score': {
  if (fields.coordinationScore == null) return false;
  const threshold = parseFloat(rule.value);
  if (Number.isNaN(threshold)) return false;
  if (rule.operator === '>') return fields.coordinationScore > threshold;
  if (rule.operator === '<') return fields.coordinationScore < threshold;
  if (rule.operator === '=') return fields.coordinationScore === threshold;
  return false;
}

case 'identical_posts': {
  if (fields.identicalPostCount == null) return false;
  const threshold = parseInt(rule.value, 10);
  if (Number.isNaN(threshold)) return false;
  if (rule.operator === '>') return fields.identicalPostCount > threshold;
  if (rule.operator === '<') return fields.identicalPostCount < threshold;
  if (rule.operator === '=') return fields.identicalPostCount === threshold;
  return false;
}

case 'repost': {
  if (rule.value.toLowerCase() === 'true') return fields.obsType === 'repost';
  if (rule.value.toLowerCase() === 'false') return fields.obsType !== 'repost';
  return false;
}
```

- [ ] **Step 3: Make evaluateRules async**

Change the signature and add the `async` keyword. The body is unchanged -- it already returns the right type, it just needs to be wrapped in a Promise:

```typescript
export async function evaluateRules(fields: ObservationFields): Promise<FilterAction> {
  const enabled = filterRules.filter((r) => r.enabled);
  if (enabled.length === 0) return null;

  let resultAction: FilterAction = null;

  for (const rule of enabled) {
    if (!matchesRule(rule, fields)) continue;
    if (rule.action === 'allow') return 'allow';
    if (rule.action === 'hide') {
      resultAction = 'hide';
    } else if (rule.action === 'flag' && resultAction !== 'hide') {
      resultAction = 'flag';
    }
  }

  return resultAction;
}
```

- [ ] **Step 4: Add evaluateRulesDetailed**

Add a new exported function below `evaluateRules`:

```typescript
export interface FilterResult {
  action: FilterAction;
  matchedRule: FilterRule | null;
  matchedValue: string;
}

/**
 * Evaluate all enabled rules and return which rule matched (if any).
 * Same precedence as evaluateRules: allow > hide > flag.
 */
export async function evaluateRulesDetailed(fields: ObservationFields): Promise<FilterResult> {
  const enabled = filterRules.filter((r) => r.enabled);
  if (enabled.length === 0) return { action: null, matchedRule: null, matchedValue: '' };

  let resultAction: FilterAction = null;
  let winningRule: FilterRule | null = null;
  let winningValue = '';

  for (const rule of enabled) {
    if (!matchesRule(rule, fields)) continue;

    if (rule.action === 'allow') {
      return {
        action: 'allow',
        matchedRule: rule,
        matchedValue: resolveMatchedValue(rule, fields),
      };
    }

    if (rule.action === 'hide') {
      resultAction = 'hide';
      winningRule = rule;
      winningValue = resolveMatchedValue(rule, fields);
    } else if (rule.action === 'flag' && resultAction !== 'hide') {
      resultAction = 'flag';
      winningRule = rule;
      winningValue = resolveMatchedValue(rule, fields);
    }
  }

  return { action: resultAction, matchedRule: winningRule, matchedValue: winningValue };
}

/**
 * Extract the actual field value that caused the rule to match.
 * Used for audit logging -- tells the user what triggered the filter.
 */
function resolveMatchedValue(rule: FilterRule, fields: ObservationFields): string {
  switch (rule.type) {
    case 'automation_score':
      return String(fields.botScore ?? '');
    case 'coordination_score':
      return String(fields.coordinationScore ?? '');
    case 'identical_posts':
      return String(fields.identicalPostCount ?? '');
    case 'repost':
      return String(fields.obsType ?? '');
    case 'account_age':
      return fields.accountCreationDate ?? '';
    case 'text':
      return (fields.rawText ?? '').slice(0, 100);
    case 'source':
      return fields.sourceApp ?? '';
    case 'location':
      return fields.location ?? '';
    case 'followers':
      return String(fields.followers ?? '');
    case 'following':
      return String(fields.following ?? '');
    case 'follower_ratio': {
      if (fields.followers != null && fields.following != null && fields.following !== 0) {
        return String((fields.followers / fields.following).toFixed(2));
      }
      return '';
    }
    case 'engagement':
      return String(fields.likes + fields.reposts);
    case 'views':
      return String(fields.views);
    case 'has_links':
      return String(fields.hasUrl);
    case 'has_media':
      return String(fields.hasMedia);
    case 'hashtag':
      return fields.hashtags.join(', ');
    case 'content_type':
      return fields.obsType ?? '';
    case 'language':
      return fields.language ?? '';
    case 'sensitive':
      return String(fields.possiblySensitive);
    default:
      return '';
  }
}
```

- [ ] **Step 5: Verify compilation**

```bash
cd /Users/bob.jansen/projects/dissipate && npx tsc --noEmit --project extension/tsconfig.json
```

The bootstrap.ts file will have errors because `evaluateRules` is now async -- that is fixed in Task 6. Verify that `feed-filter.ts` itself compiles cleanly in isolation.

- [ ] **Step 6: Commit**

```
feat(feed-filter): add coordination_score, identical_posts, repost rule types and async evaluation
```

---

## Task 4: Shield Audit Module (Extension SQLite)

**Files:**

- Create: `extension/src/background/shield-audit.ts`

**Depends on:** Nothing (uses existing `LocalSQLiteStore` pattern).

- [ ] **Step 1: Create shield-audit.ts**

Create `extension/src/background/shield-audit.ts`. This module manages the `filter_audit` table in the local wa-sqlite database. It follows the same pattern as `shield-cache.ts` -- stateless functions that receive the store as a parameter.

```typescript
import type { LocalSQLiteStore } from '../workers/storage/local-sqlite.store';

const LOG_PREFIX = '[Shield Audit]';

/**
 * SQL to create the filter_audit table and indexes.
 * Called once during store initialization (idempotent via IF NOT EXISTS).
 */
export const FILTER_AUDIT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS filter_audit (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id_hash  TEXT NOT NULL,
  rule_id       TEXT NOT NULL,
  rule_type     TEXT NOT NULL,
  action        TEXT NOT NULL,
  matched_value TEXT,
  created_at    TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_filter_audit_date
  ON filter_audit(created_at);

CREATE INDEX IF NOT EXISTS idx_filter_audit_rule
  ON filter_audit(rule_id, created_at);
`;

export interface AuditEvent {
  post_id_hash: string;
  rule_id: string;
  rule_type: string;
  action: string;
  matched_value: string;
  created_at: string;
}

export interface AuditStats {
  threats_blocked_today: number;
  accounts_flagged_today: number;
  top_rule: { rule_type: string; count: number } | null;
  total_24h: number;
  breakdown_by_type: Array<{ rule_type: string; action: string; count: number }>;
}

/**
 * Initialize the filter_audit table. Call once after store is opened.
 */
export async function initFilterAuditTable(store: LocalSQLiteStore): Promise<void> {
  try {
    await store.exec(FILTER_AUDIT_SCHEMA_SQL);
    console.log(LOG_PREFIX, 'filter_audit table initialized');
  } catch (err) {
    console.error(LOG_PREFIX, 'Failed to initialize filter_audit table:', err);
  }
}

/**
 * Batch insert audit events into the local filter_audit table.
 */
export async function insertAuditEvents(
  store: LocalSQLiteStore,
  events: AuditEvent[]
): Promise<void> {
  for (const event of events) {
    await store.run(
      `INSERT INTO filter_audit (post_id_hash, rule_id, rule_type, action, matched_value, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        event.post_id_hash,
        event.rule_id,
        event.rule_type,
        event.action,
        event.matched_value,
        event.created_at,
      ]
    );
  }
}

/**
 * Query audit statistics for Shield Insights.
 */
export async function getAuditStats(store: LocalSQLiteStore): Promise<AuditStats> {
  // Threats blocked today
  const blockedRows = await store.query<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM filter_audit
     WHERE action = 'hide' AND date(created_at) = date('now')`
  );
  const threats_blocked_today = blockedRows[0]?.cnt ?? 0;

  // Accounts flagged today (distinct post_id_hash with action='flag')
  const flaggedRows = await store.query<{ cnt: number }>(
    `SELECT COUNT(DISTINCT post_id_hash) as cnt FROM filter_audit
     WHERE action = 'flag' AND date(created_at) = date('now')`
  );
  const accounts_flagged_today = flaggedRows[0]?.cnt ?? 0;

  // Top rule (last 7 days)
  const topRuleRows = await store.query<{ rule_type: string; cnt: number }>(
    `SELECT rule_type, COUNT(*) as cnt FROM filter_audit
     WHERE created_at > datetime('now', '-7 days')
     GROUP BY rule_type ORDER BY cnt DESC LIMIT 1`
  );
  const top_rule = topRuleRows[0]
    ? { rule_type: topRuleRows[0].rule_type, count: topRuleRows[0].cnt }
    : null;

  // Total in last 24h
  const totalRows = await store.query<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM filter_audit
     WHERE created_at > datetime('now', '-1 day')`
  );
  const total_24h = totalRows[0]?.cnt ?? 0;

  // Breakdown by type (last 24h)
  const breakdownRows = await store.query<{ rule_type: string; action: string; cnt: number }>(
    `SELECT rule_type, action, COUNT(*) as cnt FROM filter_audit
     WHERE created_at > datetime('now', '-1 day')
     GROUP BY rule_type, action ORDER BY cnt DESC`
  );
  const breakdown_by_type = breakdownRows.map((r) => ({
    rule_type: r.rule_type,
    action: r.action,
    count: r.cnt,
  }));

  return {
    threats_blocked_today,
    accounts_flagged_today,
    top_rule,
    total_24h,
    breakdown_by_type,
  };
}

/**
 * Get unsynchronized audit events for server upload (Tier 2/3).
 * Returns events created since the given timestamp, up to `limit`.
 * The caller should track the last synced timestamp externally.
 */
export async function getUnsentAuditEvents(
  store: LocalSQLiteStore,
  since: string,
  limit = 100
): Promise<AuditEvent[]> {
  const rows = await store.query<AuditEvent>(
    `SELECT post_id_hash, rule_id, rule_type, action, matched_value, created_at
     FROM filter_audit
     WHERE created_at > ?
     ORDER BY created_at ASC
     LIMIT ?`,
    [since, limit]
  );
  return rows;
}

/**
 * Prune old audit events to prevent unbounded growth.
 * Keeps the last 30 days of data.
 */
export async function pruneOldAuditEvents(store: LocalSQLiteStore): Promise<void> {
  await store.run(`DELETE FROM filter_audit WHERE created_at < datetime('now', '-30 days')`);
}
```

- [ ] **Step 2: Verify compilation**

```bash
cd /Users/bob.jansen/projects/dissipate && npx tsc --noEmit --project extension/tsconfig.json
```

- [ ] **Step 3: Commit**

```
feat(shield-audit): add local SQLite audit table and query functions
```

---

## Task 5: Shield Score Sync Module (Extension)

**Files:**

- Create: `extension/src/background/shield-score-sync.ts`
- Modify: `extension/src/workers/storage/local-sqlite.store.ts`

**Depends on:** Task 2 (API endpoint exists).

- [ ] **Step 1: Add automation_score and coordination_score columns to local accounts table**

The local SQLite `accounts` table (in `extension/src/workers/storage/local-sqlite.store.ts`) needs two new columns. Since wa-sqlite does not support `IF NOT EXISTS` for `ALTER TABLE`, add a migration method to the `LocalSQLiteStore` class.

Add a private method after the existing `runSchema` method:

```typescript
private async runMigrations(): Promise<void> {
  // Add automation_score column if it doesn't exist
  try {
    await this.exec(`ALTER TABLE accounts ADD COLUMN automation_score REAL`);
  } catch {
    // Column already exists -- expected after first migration
  }

  // Add coordination_score column if it doesn't exist
  try {
    await this.exec(`ALTER TABLE accounts ADD COLUMN coordination_score REAL`);
  } catch {
    // Column already exists -- expected after first migration
  }
}
```

Call `await this.runMigrations()` at the end of the `initialize()` method, after `await this.runSchema(SCHEMA_SQL)`.

- [ ] **Step 2: Create shield-score-sync.ts**

Create `extension/src/background/shield-score-sync.ts`. This follows the same pattern as `shield-cache.ts` -- chrome.alarms for periodic sync, JWT check, tier check.

```typescript
/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import type { LocalSQLiteStore } from '../workers/storage/local-sqlite.store';

const LOG_PREFIX = '[Shield Score Sync]';
const SYNC_ALARM_NAME = 'dissipate_shield_score_sync';
const SYNC_INTERVAL_MINUTES = 5;
const LAST_SCORE_SYNC_KEY = 'dissipate_shield_last_score_sync';

interface AccountScoreItem {
  author_id_hash: string;
  automation_score: number | null;
  coordination_score: number | null;
  updated_at: string;
}

interface AccountScoresResponse {
  accounts: AccountScoreItem[];
  cursor: string | null;
}

/** Lazy reference to the SQLite store -- set by initShieldScoreSync. */
let storeRef: (() => Promise<LocalSQLiteStore>) | null = null;

/**
 * Fetch enriched account scores from the server and upsert into local accounts table.
 * Paginates through all results using cursor.
 */
async function syncScoresFromApi(): Promise<void> {
  if (!storeRef) {
    console.warn(LOG_PREFIX, 'Store not initialized -- skipping sync');
    return;
  }

  const configManager = new ConfigManager();
  const jwtToken = await configManager.getJwtToken();
  if (!jwtToken) {
    console.log(LOG_PREFIX, 'No JWT -- skipping score sync');
    return;
  }

  const tier = await configManager.getTier();
  if (tier < 2) {
    console.log(LOG_PREFIX, 'Tier', tier, '-- skipping score sync');
    return;
  }

  const apiBaseUrl = await configManager.getApiBaseUrl();

  // Read last sync timestamp
  const syncData = await new Promise<Record<string, unknown>>((resolve) => {
    chrome.storage.local.get({ [LAST_SCORE_SYNC_KEY]: null }, resolve);
  });
  const since = (syncData[LAST_SCORE_SYNC_KEY] as string) ?? new Date(0).toISOString();

  let cursor: string | null = null;
  let totalUpserted = 0;

  try {
    const store = await storeRef();

    // Paginate through all results
    do {
      const params = new URLSearchParams({ since });
      if (cursor) params.set('cursor', cursor);

      const url = `${apiBaseUrl}/v1/shield/account-scores?${params.toString()}`;
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${jwtToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.status === 401) {
        console.warn(LOG_PREFIX, 'JWT expired -- clearing token');
        await configManager.clearJwtToken();
        return;
      }

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        console.error(LOG_PREFIX, 'API error:', response.status, text.slice(0, 200));
        return;
      }

      const data = (await response.json()) as AccountScoresResponse;
      const accounts = data.accounts ?? [];

      // Upsert enriched scores into local accounts table.
      // Score resolution: max(local, server) -- conservative approach.
      // The server returns platform_author_id which maps to author_id_hash
      // on the extension side (both are HMAC'd).
      for (const account of accounts) {
        await store.run(
          `UPDATE accounts SET
             automation_score = MAX(COALESCE(automation_score, 0), ?),
             coordination_score = MAX(COALESCE(coordination_score, 0), ?)
           WHERE author_id_hash = ?`,
          [account.automation_score ?? 0, account.coordination_score ?? 0, account.author_id_hash]
        );
        totalUpserted++;
      }

      cursor = data.cursor;
    } while (cursor !== null);

    // Update last sync timestamp
    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ [LAST_SCORE_SYNC_KEY]: new Date().toISOString() }, resolve);
    });

    if (totalUpserted > 0) {
      console.log(LOG_PREFIX, 'Synced', totalUpserted, 'account scores from server');
    }
  } catch (err) {
    console.error(LOG_PREFIX, 'Score sync failed:', err);
  }
}

/**
 * Initialize the Shield score sync system.
 * @param getStore -- async getter for the LocalSQLiteStore (lazy init).
 */
export function initShieldScoreSync(getStore: () => Promise<LocalSQLiteStore>): void {
  storeRef = getStore;

  // Set up periodic sync via chrome.alarms
  chrome.alarms.create(SYNC_ALARM_NAME, {
    delayInMinutes: 0.5, // First sync ~30 seconds after startup
    periodInMinutes: SYNC_INTERVAL_MINUTES,
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SYNC_ALARM_NAME) {
      syncScoresFromApi();
    }
  });

  // Sync immediately on login
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes['dissipate_jwt_token']?.newValue) {
      syncScoresFromApi();
    }
  });
}

/**
 * Force an immediate score sync (e.g., from popup or dashboard).
 */
export function forceScoreSync(): void {
  syncScoresFromApi();
}
```

- [ ] **Step 3: Verify compilation**

```bash
cd /Users/bob.jansen/projects/dissipate && npx tsc --noEmit --project extension/tsconfig.json
```

- [ ] **Step 4: Commit**

```
feat(shield-score-sync): add periodic server score pull for Tier 2/3 enrichment
```

---

## Task 6: Bootstrap Async Migration + Audit Logging

**Files:**

- Modify: `extension/src/content-scripts/bootstrap.ts`

**Depends on:** Task 3 (async evaluateRules), Task 4 (audit module).

- [ ] **Step 1: Add sendToSW helper to bootstrap.ts**

The bootstrap content script needs a `sendToSW` helper (same pattern as `shield-overlay.ts`). Add it near the top, after the imports:

```typescript
/**
 * Send a typed message to the service worker and return the response data.
 */
function sendToSW<T>(type: string, payload: unknown): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve((response?.data ?? response) as T);
      });
    } catch {
      resolve(null);
    }
  });
}
```

- [ ] **Step 2: Add sha256Hex import**

Add to the imports at the top of `bootstrap.ts`:

```typescript
import { sha256Hex } from '../shared/crypto/hmac';
```

- [ ] **Step 3: Make extractFields async with SQLite lookups**

Replace the existing `extractFields` function:

```typescript
interface AccountScores {
  automation_score: number | null;
  coordination_score: number | null;
}

/** Extract the fields needed for filter evaluation from a raw observation. */
async function extractFields(obs: RawObservation): Promise<ObservationFields> {
  // Lookup account scores from local SQLite (enriched by server for Tier 2/3)
  const scores = await sendToSW<AccountScores>('SHIELD_LOOKUP_SCORES', {
    authorId: obs.platform_author_id,
  });

  // Count identical posts by same author with same text hash
  const textHash = obs.raw_text ? await sha256Hex(obs.raw_text) : null;
  const identicalCount = textHash
    ? await sendToSW<number>('SHIELD_COUNT_IDENTICAL', {
        authorId: obs.platform_author_id,
        textHash,
      })
    : null;

  return {
    rawText: obs.raw_text || null,
    botScore: scores?.automation_score ?? null,
    coordinationScore: scores?.coordination_score ?? null,
    identicalPostCount: identicalCount ?? null,
    accountCreationDate: obs.account_creation_date ?? null,
    sourceApp: obs.source_app ?? null,
    location: obs.location ?? null,
    followers: obs.followers ?? null,
    following: obs.following ?? null,
    hasUrl: obs.has_url ?? false,
    hasMedia: obs.has_media ?? false,
    likes: obs.likes ?? 0,
    reposts: obs.reposts ?? 0,
    views: obs.views ?? 0,
    hashtags: obs.hashtags ?? [],
    obsType: obs.obs_type ?? null,
    language: obs.language ?? null,
    possiblySensitive: obs.possibly_sensitive ?? false,
    platform: obs.platform ?? null,
  };
}
```

- [ ] **Step 4: Update imports from feed-filter**

Update the feed-filter import to include `evaluateRulesDetailed`:

```typescript
import { initFilterRules, evaluateRules, evaluateRulesDetailed } from './feed-filter';
import type { ObservationFields, FilterResult } from './feed-filter';
```

- [ ] **Step 5: Replace applyFilters with async version + audit logging**

Replace the existing `applyFilters` function:

```typescript
async function applyFilters(batch: RawObservation[]): Promise<void> {
  const pending: Array<{
    postId: string;
    action: 'hide' | 'flag';
    ruleId: string;
    ruleType: string;
    matchedValue: string;
  }> = [];

  for (const obs of batch) {
    const fields = await extractFields(obs);
    trackObservation(obs.platform_post_id, fields);
    const result = await evaluateRulesDetailed(fields);

    if (result.action === 'hide' || result.action === 'flag') {
      pending.push({
        postId: obs.platform_post_id,
        action: result.action,
        ruleId: result.matchedRule?.id ?? 'unknown',
        ruleType: result.matchedRule?.type ?? 'unknown',
        matchedValue: result.matchedValue,
      });
    }
  }

  if (pending.length === 0) return;

  // Apply DOM changes with retry delays (tweet DOM may not be rendered yet)
  const delays = [100, 400, 1200];
  for (const delay of delays) {
    setTimeout(() => {
      for (const { postId, action } of pending) {
        if (action === 'hide') hideTweetByPostId(postId);
        else flagTweetByPostId(postId);
      }
    }, delay);
  }

  // Log audit events (fire-and-forget to service worker)
  sendToSW('SHIELD_AUDIT_LOG', {
    events: pending.map((p) => ({
      post_id: p.postId,
      rule_id: p.ruleId,
      rule_type: p.ruleType,
      action: p.action,
      matched_value: p.matchedValue,
    })),
  });
}
```

- [ ] **Step 6: Update the storage.onChanged re-evaluation to be async**

The `chrome.storage.onChanged` listener that re-evaluates rules on change currently calls `evaluateRules` synchronously. Update it:

```typescript
chrome.storage.onChanged.addListener((changes) => {
  if (changes['dissipate_filter_rules']) {
    clearAllFilterDecorations();
    for (const [postId, fields] of recentObservations) {
      evaluateRules(fields).then((action) => {
        if (action === 'hide') hideTweetByPostId(postId);
        else if (action === 'flag') flagTweetByPostId(postId);
      });
    }
  }
});
```

- [ ] **Step 7: Verify compilation**

```bash
cd /Users/bob.jansen/projects/dissipate && npx tsc --noEmit --project extension/tsconfig.json
```

- [ ] **Step 8: Commit**

```
feat(bootstrap): async extractFields with SQLite score lookups and audit logging
```

---

## Task 7: Service Worker Message Handlers

**Files:**

- Modify: `extension/src/background/service-worker.ts`

**Depends on:** Task 4 (shield-audit module), Task 5 (shield-score-sync module).

- [ ] **Step 1: Import new modules**

Add imports at the top of `service-worker.ts`:

```typescript
import {
  initFilterAuditTable,
  insertAuditEvents,
  getAuditStats,
  getUnsentAuditEvents,
  pruneOldAuditEvents,
} from './shield-audit';
import type { AuditEvent } from './shield-audit';
import { initShieldScoreSync, forceScoreSync } from './shield-score-sync';
```

- [ ] **Step 2: Initialize audit table and score sync**

After the existing `initShieldCache()` call (around line 69), add:

```typescript
// Initialize filter audit table (runs migration)
getStore()
  .then((store) => {
    initFilterAuditTable(store);
  })
  .catch(console.error);

// Initialize score sync (Tier 2/3 enrichment)
initShieldScoreSync(getStore);
```

- [ ] **Step 3: Add SHIELD_LOOKUP_SCORES handler**

Add a new case in the `routeMessage` switch, before the `default` case:

```typescript
case 'SHIELD_LOOKUP_SCORES': {
  const { authorId } = message.payload as { authorId: string };
  try {
    const store = await getStore();
    // Look up by raw author ID -- the content script sends the raw platform_author_id.
    // We need to HMAC it first to match the local accounts table (keyed by author_id_hash).
    const configManager = new ConfigManager();
    const keyBytes = await configManager.getHmacKeyBytes();
    if (!keyBytes) return { handled: true, data: null };
    const hmacKey = await importHmacKey(keyBytes);
    const authorIdHash = await hmacHex(authorId.toLowerCase(), hmacKey);

    const rows = await store.query<{
      automation_score: number | null;
      coordination_score: number | null;
    }>(
      'SELECT automation_score, coordination_score FROM accounts WHERE author_id_hash = ?',
      [authorIdHash],
    );
    return { handled: true, data: rows[0] ?? null };
  } catch (err) {
    console.warn('[Dissipate SW] SHIELD_LOOKUP_SCORES failed:', err);
    return { handled: true, data: null };
  }
}
```

- [ ] **Step 4: Add SHIELD_COUNT_IDENTICAL handler**

```typescript
case 'SHIELD_COUNT_IDENTICAL': {
  const { authorId, textHash } = message.payload as { authorId: string; textHash: string };
  try {
    const store = await getStore();
    const configManager = new ConfigManager();
    const keyBytes = await configManager.getHmacKeyBytes();
    if (!keyBytes) return { handled: true, data: 0 };
    const hmacKey = await importHmacKey(keyBytes);
    const authorIdHash = await hmacHex(authorId.toLowerCase(), hmacKey);

    // Count observations with same text_hash by same author.
    // The textHash from the content script is a SHA-256 of raw_text,
    // which matches the text_hash column in observations.
    const rows = await store.query<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM observations
       WHERE author_id_hash = ? AND text_hash = ?`,
      [authorIdHash, textHash],
    );
    return { handled: true, data: rows[0]?.cnt ?? 0 };
  } catch (err) {
    console.warn('[Dissipate SW] SHIELD_COUNT_IDENTICAL failed:', err);
    return { handled: true, data: 0 };
  }
}
```

- [ ] **Step 5: Add SHIELD_AUDIT_LOG handler**

```typescript
case 'SHIELD_AUDIT_LOG': {
  const { events } = message.payload as {
    events: Array<{
      post_id: string;
      rule_id: string;
      rule_type: string;
      action: string;
      matched_value: string;
    }>;
  };

  // Fire-and-forget: insert into local SQLite
  (async () => {
    try {
      const store = await getStore();
      const configManager = new ConfigManager();
      const keyBytes = await configManager.getHmacKeyBytes();

      // Pseudonymize post_id before storing in audit log
      let localHmacKey: CryptoKey | null = null;
      if (keyBytes) localHmacKey = await importHmacKey(keyBytes);

      const auditEvents: AuditEvent[] = [];
      for (const e of events) {
        const postIdHash = localHmacKey
          ? await hmacHex(e.post_id.toLowerCase(), localHmacKey)
          : e.post_id;

        auditEvents.push({
          post_id_hash: postIdHash,
          rule_id: e.rule_id,
          rule_type: e.rule_type,
          action: e.action,
          matched_value: e.matched_value,
          created_at: new Date().toISOString(),
        });
      }

      await insertAuditEvents(store, auditEvents);
    } catch (err) {
      console.warn('[Dissipate SW] SHIELD_AUDIT_LOG insert failed:', err);
    }
  })();

  return { handled: true };
}
```

- [ ] **Step 6: Add SHIELD_AUDIT_STATS handler**

```typescript
case 'SHIELD_AUDIT_STATS': {
  try {
    const store = await getStore();
    const stats = await getAuditStats(store);
    return { handled: true, data: stats };
  } catch (err) {
    console.warn('[Dissipate SW] SHIELD_AUDIT_STATS failed:', err);
    return { handled: true, data: null };
  }
}
```

- [ ] **Step 7: Add SHIELD_SYNC_SCORES handler**

```typescript
case 'SHIELD_SYNC_SCORES': {
  forceScoreSync();
  return { handled: true };
}
```

- [ ] **Step 8: Set up periodic audit sync to server (Tier 2/3)**

Add a new chrome.alarm for audit event upload. Place this after the score sync initialization code added in Step 2. Add these constants at the top of the file (near other constant declarations):

```typescript
const AUDIT_SYNC_ALARM = 'dissipate_shield_audit_sync';
const AUDIT_LAST_SYNC_KEY = 'dissipate_shield_audit_last_sync';
```

Add the alarm setup after the score sync init:

```typescript
// Set up periodic audit event upload to server (Tier 2/3)
chrome.alarms.create(AUDIT_SYNC_ALARM, {
  delayInMinutes: 2,
  periodInMinutes: 15,
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUDIT_SYNC_ALARM) {
    syncAuditEventsToServer();
  }
});
```

Add the sync function:

```typescript
async function syncAuditEventsToServer(): Promise<void> {
  try {
    const configManager = new ConfigManager();
    const tier = await configManager.getTier();
    if (tier < 2) return;

    const jwtToken = await configManager.getJwtToken();
    if (!jwtToken) return;

    const apiBaseUrl = await configManager.getApiBaseUrl();
    const store = await getStore();

    // Read last sync timestamp
    const syncData = await new Promise<Record<string, unknown>>((resolve) => {
      chrome.storage.local.get({ [AUDIT_LAST_SYNC_KEY]: new Date(0).toISOString() }, resolve);
    });
    const since = (syncData[AUDIT_LAST_SYNC_KEY] as string) ?? new Date(0).toISOString();

    const events = await getUnsentAuditEvents(store, since, 100);
    if (events.length === 0) return;

    const response = await fetch(`${apiBaseUrl}/v1/shield/audit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ events }),
    });

    if (response.ok) {
      // Record the timestamp of the last synced event
      const lastEvent = events[events.length - 1];
      if (lastEvent) {
        await new Promise<void>((resolve) => {
          chrome.storage.local.set({ [AUDIT_LAST_SYNC_KEY]: lastEvent.created_at }, resolve);
        });
      }
      console.log('[Shield Audit Sync] Uploaded', events.length, 'audit events');
    } else if (response.status === 401) {
      await configManager.clearJwtToken();
    } else {
      console.warn('[Shield Audit Sync] Upload failed:', response.status);
    }

    // Prune old local events periodically
    await pruneOldAuditEvents(store);
  } catch (err) {
    console.warn('[Shield Audit Sync] Failed:', err);
  }
}
```

- [ ] **Step 9: Verify compilation**

```bash
cd /Users/bob.jansen/projects/dissipate && npx tsc --noEmit --project extension/tsconfig.json
```

- [ ] **Step 10: Commit**

```
feat(service-worker): add Shield score lookup, identical post count, audit log, and score sync handlers
```

---

## Task 8: End-to-End Verification

**Files:** None (verification only).

- [ ] **Step 1: Full TypeScript compilation check**

```bash
cd /Users/bob.jansen/projects/dissipate
npx tsc --noEmit --project extension/tsconfig.json
npx tsc --noEmit --project apps/api/tsconfig.json
```

- [ ] **Step 2: Run existing tests**

```bash
cd /Users/bob.jansen/projects/dissipate && pnpm test
```

Fix any breakages caused by the async signature changes.

- [ ] **Step 3: Verify the extension builds**

```bash
cd /Users/bob.jansen/projects/dissipate && pnpm --filter extension build
```

- [ ] **Step 4: Verify the API builds**

```bash
cd /Users/bob.jansen/projects/dissipate && pnpm --filter api build
```

- [ ] **Step 5: Manual smoke test checklist**

1. Load the extension in Chrome (`chrome://extensions`, developer mode, "Load unpacked" the `extension/dist` folder).
2. Open X/Twitter and scroll the feed -- observe that observations still flow (status dot appears).
3. Add a filter rule via the popup (e.g., `automation_score > 0.5 -> hide`).
4. Verify that the new rule types (`coordination_score`, `identical_posts`, `repost`) are accepted.
5. Inspect the local SQLite database (via `chrome.runtime.sendMessage({ type: 'SHIELD_AUDIT_STATS' })` in the background page console) to confirm audit events are being recorded.
6. For Tier 2/3: verify that `SHIELD_LOOKUP_SCORES` returns enriched scores after the score sync alarm fires.

---

## Dependency Graph

```
Task 1 (schema) ----------------------> Task 2 (API endpoints)
                                              |
Task 3 (feed-filter rule types)               |
       |                                      |
Task 4 (shield-audit module) ---------> Task 7 (service worker handlers)
       |                                      |
Task 5 (shield-score-sync) -----------> Task 7
       |                                      |
Task 6 (bootstrap async) -------------> Task 7
                                              |
                                       Task 8 (verification)
```

Tasks 1, 3, 4, and 5 are independent and can be parallelized across sub-agents. Task 2 depends on Task 1. Task 6 depends on Task 3. Task 7 depends on Tasks 4, 5, and 6. Task 8 depends on all.
