# Dashboard Data Layer & API Endpoints — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the database tables, worker changes, materialized views, and API endpoints that the dashboard UI (Plan 2) and Grafana stack (Plan 3) depend on.

**Architecture:** Two new DB tables (alerts, account_score_snapshots) + two materialized views for aggregations. Alert-publisher worker writes alerts to DB alongside WebSocket push. ML ensemble worker appends score snapshots. Four new NestJS API modules (stats, accounts, alerts, network) following existing controller/repository/module patterns. All endpoints versioned at `/v1/`.

**Tech Stack:** NestJS 10, Drizzle ORM 0.44.2, PostgreSQL (TimescaleDB), Vitest, asyncpg (Python workers)

---

## File Map

### New files

```
infrastructure/database/schema/alerts.schema.ts
infrastructure/database/schema/account-score-snapshots.schema.ts
apps/api/src/app/modules/stats/stats.module.ts
apps/api/src/app/modules/stats/stats.controller.ts
apps/api/src/app/modules/stats/stats.repository.ts
apps/api/src/app/modules/accounts/accounts.module.ts
apps/api/src/app/modules/accounts/accounts.controller.ts
apps/api/src/app/modules/accounts/accounts.repository.ts
apps/api/src/app/modules/alerts/alerts.module.ts
apps/api/src/app/modules/alerts/alerts.controller.ts
apps/api/src/app/modules/alerts/alerts.repository.ts
apps/api/src/app/modules/alerts/dto/acknowledge-alert.dto.ts
apps/api/src/app/modules/network/network.module.ts
apps/api/src/app/modules/network/network.controller.ts
apps/api/src/app/modules/network/network.repository.ts
apps/api/test/unit/stats/stats.controller.spec.ts
apps/api/test/unit/stats/stats.repository.spec.ts
apps/api/test/unit/accounts/accounts.controller.spec.ts
apps/api/test/unit/accounts/accounts.repository.spec.ts
apps/api/test/unit/alerts/alerts.controller.spec.ts
apps/api/test/unit/alerts/alerts.repository.spec.ts
apps/api/test/unit/network/network.controller.spec.ts
apps/api/test/unit/network/network.repository.spec.ts
```

### Modified files

```
infrastructure/database/schema/index.ts                          — add new schema exports
apps/api/src/app.module.ts                                       — register new modules
apps/analysis-pipeline/src/alert-publisher/alert-publisher.worker.ts — add DB persistence
services/ml-ensemble/src/ml_ensemble_worker/worker.py            — add score snapshot insert
infra/docker-compose/init/postgres/01-init.sql                   — add new tables + materialized views
```

---

### Task 1: Alerts DB Schema

**Files:**

- Create: `infrastructure/database/schema/alerts.schema.ts`
- Modify: `infrastructure/database/schema/index.ts`

- [ ] **Step 1: Create alerts schema**

```typescript
// infrastructure/database/schema/alerts.schema.ts
import { pgTable, uuid, timestamp, text, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const alerts = pgTable(
  'alerts',
  {
    alert_id: uuid('alert_id').defaultRandom().primaryKey(),
    type: text('type').notNull(),
    severity: text('severity').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    account_id: text('account_id'),
    campaign_id: uuid('campaign_id'),
    created_at: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    acknowledged_at: timestamp('acknowledged_at', { withTimezone: true }),
    acknowledged_by: uuid('acknowledged_by'),
    dismissed_at: timestamp('dismissed_at', { withTimezone: true }),
    dismissed_by: uuid('dismissed_by'),
  },
  (table) => ({
    severityIdx: index('idx_alerts_severity').on(table.severity, table.created_at),
    typeIdx: index('idx_alerts_type').on(table.type, table.created_at),
    createdIdx: index('idx_alerts_created').on(table.created_at),
  })
);
```

- [ ] **Step 2: Add to barrel export**

Add to `infrastructure/database/schema/index.ts`:

```typescript
export { alerts } from './alerts.schema.js';
```

- [ ] **Step 3: Commit**

```bash
git add infrastructure/database/schema/alerts.schema.ts infrastructure/database/schema/index.ts
git commit -m "feat(schema): add alerts table"
```

---

### Task 2: Account Score Snapshots DB Schema

**Files:**

- Create: `infrastructure/database/schema/account-score-snapshots.schema.ts`
- Modify: `infrastructure/database/schema/index.ts`

- [ ] **Step 1: Create schema**

```typescript
// infrastructure/database/schema/account-score-snapshots.schema.ts
import { pgTable, bigserial, text, real, timestamp, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const accountScoreSnapshots = pgTable(
  'account_score_snapshots',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    platform_author_id: text('platform_author_id').notNull(),
    automation_score: real('automation_score').notNull(),
    coordination_score: real('coordination_score').notNull(),
    computed_at: timestamp('computed_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (table) => ({
    authorIdx: index('idx_score_snapshots_author').on(table.platform_author_id, table.computed_at),
  })
);
```

- [ ] **Step 2: Add to barrel export**

Add to `infrastructure/database/schema/index.ts`:

```typescript
export { accountScoreSnapshots } from './account-score-snapshots.schema.js';
```

- [ ] **Step 3: Commit**

```bash
git add infrastructure/database/schema/account-score-snapshots.schema.ts infrastructure/database/schema/index.ts
git commit -m "feat(schema): add account_score_snapshots table"
```

---

### Task 3: SQL Migration — New Tables + Materialized Views

**Files:**

- Modify: `infra/docker-compose/init/postgres/01-init.sql`

- [ ] **Step 1: Add new tables and materialized views to init SQL**

Append to the end of `infra/docker-compose/init/postgres/01-init.sql`:

```sql
-- Alerts table
CREATE TABLE IF NOT EXISTS alerts (
  alert_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type            TEXT NOT NULL,
  severity        TEXT NOT NULL,
  title           TEXT NOT NULL,
  body            TEXT,
  account_id      TEXT,
  campaign_id     UUID,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by UUID,
  dismissed_at    TIMESTAMPTZ,
  dismissed_by    UUID
);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts (severity, created_at);
CREATE INDEX IF NOT EXISTS idx_alerts_type ON alerts (type, created_at);
CREATE INDEX IF NOT EXISTS idx_alerts_created ON alerts (created_at);

-- Account score snapshots (append-only history)
CREATE TABLE IF NOT EXISTS account_score_snapshots (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform_author_id  TEXT NOT NULL,
  automation_score    REAL NOT NULL,
  coordination_score  REAL NOT NULL,
  computed_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_score_snapshots_author
  ON account_score_snapshots (platform_author_id, computed_at DESC);

-- Materialized view: observation throughput per hour (last 24h)
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_throughput_hourly AS
SELECT date_trunc('hour', created_at) AS bucket,
       COUNT(*) AS obs_count
FROM observations
WHERE created_at > now() - INTERVAL '24 hours'
GROUP BY 1 ORDER BY 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_throughput_bucket ON mv_throughput_hourly (bucket);

-- Materialized view: automation score distribution
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_score_distribution AS
SELECT width_bucket(automation_score, 0, 1, 10) AS bucket,
       COUNT(*) AS count
FROM accounts
WHERE automation_score IS NOT NULL
GROUP BY 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_score_dist_bucket ON mv_score_distribution (bucket);
```

- [ ] **Step 2: Commit**

```bash
git add infra/docker-compose/init/postgres/01-init.sql
git commit -m "feat(db): add alerts, score_snapshots tables and materialized views"
```

---

### Task 4: Alert-Publisher Worker — Persist Alerts to DB

**Files:**

- Modify: `apps/analysis-pipeline/src/alert-publisher/alert-publisher.worker.ts`
- Modify: `apps/analysis-pipeline/src/alert-publisher/alert-publisher.module.ts`
- Test: `apps/analysis-pipeline/test/unit/alert-publisher.worker.spec.ts`

- [ ] **Step 1: Read current alert-publisher worker and module**

Read these files to understand current structure before modifying:

- `apps/analysis-pipeline/src/alert-publisher/alert-publisher.worker.ts`
- `apps/analysis-pipeline/src/alert-publisher/alert-publisher.module.ts`
- `apps/analysis-pipeline/src/alert-publisher/alert-publisher-repo.drizzle.ts`
- `apps/analysis-pipeline/test/unit/alert-publisher.worker.spec.ts`

- [ ] **Step 2: Add persistAlert method to alert-publisher repo**

In `apps/analysis-pipeline/src/alert-publisher/alert-publisher-repo.drizzle.ts`, add:

```typescript
import { alerts } from '../../../../infrastructure/database/schema/alerts.schema';

async persistAlert(dto: {
  type: string;
  severity: string;
  title: string;
  body?: string;
  account_id?: string;
  campaign_id?: string;
}): Promise<void> {
  await this.db.insert(alerts).values({
    type: dto.type,
    severity: dto.severity,
    title: dto.title,
    body: dto.body ?? null,
    account_id: dto.account_id ?? null,
    campaign_id: dto.campaign_id ?? null,
  });
}
```

- [ ] **Step 3: Update handleAlertPush to persist before emitting**

In `apps/analysis-pipeline/src/alert-publisher/alert-publisher.worker.ts`, modify `handleAlertPush`:

```typescript
async handleAlertPush(dto: ScorePushbackDto): Promise<void> {
  // Persist to DB first for durability
  await this.repo.persistAlert({
    type: dto.entity_type === 'campaign' ? 'campaign_detected' : 'score_threshold',
    severity: this.deriveSeverity(dto),
    title: `${dto.entity_type} alert: ${dto.entity_id}`,
    body: JSON.stringify(dto),
    account_id: dto.entity_type === 'account' ? dto.entity_id : undefined,
    campaign_id: dto.entity_type === 'campaign' ? dto.entity_id : undefined,
  });

  const room = await this.repo.getSocketRoomForCollector(dto.entity_id);
  if (!room) {
    this.logger.warn(`No socket room for entity ${dto.entity_id}`);
    return;
  }
  await this.gateway.emitToRoom(room, dto);
}

private deriveSeverity(dto: ScorePushbackDto): string {
  if (dto.entity_type === 'campaign') return 'high';
  const scores = (dto as any).scores;
  if (scores?.automation > 0.8 || scores?.coordination > 0.8) return 'high';
  if (scores?.automation > 0.5 || scores?.coordination > 0.5) return 'medium';
  return 'low';
}
```

- [ ] **Step 4: Update unit test**

Add test case to `apps/analysis-pipeline/test/unit/alert-publisher.worker.spec.ts`:

```typescript
it('persists alert to DB before emitting to WebSocket', async () => {
  mockRepo.persistAlert = vi.fn().mockResolvedValue(undefined);
  mockRepo.getSocketRoomForCollector.mockResolvedValue('room-1');
  mockGateway.emitToRoom.mockResolvedValue(undefined);

  await worker.handleAlertPush({
    entity_id: 'acc-1',
    entity_type: 'account',
    scores: { automation: 0.9, coordination: 0.3 },
  } as any);

  expect(mockRepo.persistAlert).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'score_threshold',
      severity: 'high',
      account_id: 'acc-1',
    })
  );
  expect(mockGateway.emitToRoom).toHaveBeenCalled();
});
```

- [ ] **Step 5: Run tests**

Run: `npx vitest run apps/analysis-pipeline/test/unit/alert-publisher.worker.spec.ts`
Expected: All tests pass

- [ ] **Step 6: Commit**

```bash
git add apps/analysis-pipeline/src/alert-publisher/ apps/analysis-pipeline/test/unit/alert-publisher.worker.spec.ts
git commit -m "feat(alert-publisher): persist alerts to DB before WebSocket push"
```

---

### Task 5: ML Ensemble Worker — Insert Score Snapshots

**Files:**

- Modify: `services/ml-ensemble/src/ml_ensemble_worker/worker.py`

- [ ] **Step 1: Read current worker**

Read `services/ml-ensemble/src/ml_ensemble_worker/worker.py` to find the `_update_account_scores` method.

- [ ] **Step 2: Add \_insert_score_snapshot method**

Add after `_update_account_scores`:

```python
@staticmethod
async def _insert_score_snapshot(
    pool: asyncpg.Pool,
    platform_author_id: str,
    automation_score: float,
    coordination_score: float,
) -> None:
    async with pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO account_score_snapshots
                (platform_author_id, automation_score, coordination_score)
            VALUES ($1, $2, $3)
            """,
            platform_author_id,
            automation_score,
            coordination_score,
        )
```

- [ ] **Step 3: Call from process() after \_update_account_scores**

Find the line calling `_update_account_scores` and add immediately after:

```python
await self._insert_score_snapshot(
    pool, platform_author_id, automation_score, coordination_score
)
```

- [ ] **Step 4: Commit**

```bash
git add services/ml-ensemble/src/ml_ensemble_worker/worker.py
git commit -m "feat(ml-ensemble): append score snapshots on each recompute"
```

---

### Task 6: Stats Repository + Tests

**Files:**

- Create: `apps/api/src/app/modules/stats/stats.repository.ts`
- Create: `apps/api/test/unit/stats/stats.repository.spec.ts`

- [ ] **Step 1: Write failing test**

```typescript
// apps/api/test/unit/stats/stats.repository.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StatsRepository } from '../../../src/app/modules/stats/stats.repository';

const mockDb = {
  select: vi.fn(),
  execute: vi.fn(),
};

describe('StatsRepository', () => {
  let repo: StatsRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repo = new StatsRepository(mockDb as any);
  });

  it('getOverview returns aggregate counts', async () => {
    mockDb.execute.mockResolvedValue([
      {
        observations: 219,
        accounts: 185,
        edges: 121,
        collectors: 1,
        alerts_24h: 5,
      },
    ]);
    const result = await repo.getOverview();
    expect(result).toHaveProperty('observations');
    expect(result).toHaveProperty('accounts');
    expect(result).toHaveProperty('edges');
    expect(result).toHaveProperty('collectors');
    expect(result).toHaveProperty('alerts_24h');
  });

  it('getThroughput returns hourly buckets', async () => {
    mockDb.execute.mockResolvedValue([
      { bucket: '2026-05-18T10:00:00Z', obs_count: 42 },
      { bucket: '2026-05-18T11:00:00Z', obs_count: 58 },
    ]);
    const result = await repo.getThroughput();
    expect(result).toHaveLength(2);
    expect(result[0]).toHaveProperty('bucket');
    expect(result[0]).toHaveProperty('obs_count');
  });

  it('getScoreDistribution returns histogram buckets', async () => {
    mockDb.execute.mockResolvedValue([
      { bucket: 1, count: 10 },
      { bucket: 5, count: 30 },
    ]);
    const result = await repo.getScoreDistribution();
    expect(result).toHaveLength(2);
    expect(result[0]).toHaveProperty('bucket');
    expect(result[0]).toHaveProperty('count');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/api/test/unit/stats/stats.repository.spec.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement repository**

```typescript
// apps/api/src/app/modules/stats/stats.repository.ts
import { Injectable, Inject } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';

@Injectable()
export class StatsRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async getOverview(): Promise<{
    observations: number;
    accounts: number;
    edges: number;
    collectors: number;
    alerts_24h: number;
  }> {
    const [row] = await this.db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM observations) AS observations,
        (SELECT COUNT(*)::int FROM accounts) AS accounts,
        (SELECT COUNT(*)::int FROM edges) AS edges,
        (SELECT COUNT(*)::int FROM collectors WHERE active = true) AS collectors,
        (SELECT COUNT(*)::int FROM alerts WHERE created_at > now() - INTERVAL '24 hours') AS alerts_24h
    `);
    return row as any;
  }

  async getThroughput(): Promise<Array<{ bucket: string; obs_count: number }>> {
    const rows = await this.db.execute(sql`
      SELECT bucket::text, obs_count::int
      FROM mv_throughput_hourly
      ORDER BY bucket
    `);
    return rows as any;
  }

  async getScoreDistribution(): Promise<Array<{ bucket: number; count: number }>> {
    const rows = await this.db.execute(sql`
      SELECT bucket::int, count::int
      FROM mv_score_distribution
      ORDER BY bucket
    `);
    return rows as any;
  }
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run apps/api/test/unit/stats/stats.repository.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/stats/stats.repository.ts apps/api/test/unit/stats/stats.repository.spec.ts
git commit -m "feat(api): add stats repository with overview, throughput, score distribution"
```

---

### Task 7: Stats Controller + Module

**Files:**

- Create: `apps/api/src/app/modules/stats/stats.controller.ts`
- Create: `apps/api/src/app/modules/stats/stats.module.ts`
- Create: `apps/api/test/unit/stats/stats.controller.spec.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Write failing controller test**

```typescript
// apps/api/test/unit/stats/stats.controller.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StatsController } from '../../../src/app/modules/stats/stats.controller';

const mockRepo = {
  getOverview: vi.fn(),
  getThroughput: vi.fn(),
  getScoreDistribution: vi.fn(),
};

describe('StatsController', () => {
  let controller: StatsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new StatsController(mockRepo as any);
  });

  it('GET /stats/overview returns aggregate counts', async () => {
    const data = { observations: 219, accounts: 185, edges: 121, collectors: 1, alerts_24h: 5 };
    mockRepo.getOverview.mockResolvedValue(data);
    expect(await controller.getOverview()).toEqual(data);
  });

  it('GET /stats/throughput returns hourly buckets', async () => {
    const data = [{ bucket: '2026-05-18T10:00:00Z', obs_count: 42 }];
    mockRepo.getThroughput.mockResolvedValue(data);
    expect(await controller.getThroughput()).toEqual(data);
  });

  it('GET /stats/score-distribution returns histogram', async () => {
    const data = [{ bucket: 1, count: 10 }];
    mockRepo.getScoreDistribution.mockResolvedValue(data);
    expect(await controller.getScoreDistribution()).toEqual(data);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/api/test/unit/stats/stats.controller.spec.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement controller**

```typescript
// apps/api/src/app/modules/stats/stats.controller.ts
import { Controller, Get } from '@nestjs/common';
import { StatsRepository } from './stats.repository';

@Controller({ path: 'stats', version: '1' })
export class StatsController {
  constructor(private readonly repo: StatsRepository) {}

  @Get('overview')
  getOverview() {
    return this.repo.getOverview();
  }

  @Get('throughput')
  getThroughput() {
    return this.repo.getThroughput();
  }

  @Get('score-distribution')
  getScoreDistribution() {
    return this.repo.getScoreDistribution();
  }
}
```

- [ ] **Step 4: Create module**

```typescript
// apps/api/src/app/modules/stats/stats.module.ts
import { Module } from '@nestjs/common';
import { StatsController } from './stats.controller';
import { StatsRepository } from './stats.repository';

@Module({
  controllers: [StatsController],
  providers: [StatsRepository],
})
export class StatsModule {}
```

- [ ] **Step 5: Register in app.module.ts**

Add `StatsModule` to imports in `apps/api/src/app.module.ts`:

```typescript
import { StatsModule } from './app/modules/stats/stats.module';
// Add to @Module imports array
```

- [ ] **Step 6: Run tests**

Run: `npx vitest run apps/api/test/unit/stats/stats.controller.spec.ts`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/app/modules/stats/ apps/api/test/unit/stats/ apps/api/src/app.module.ts
git commit -m "feat(api): add stats controller with overview, throughput, score distribution endpoints"
```

---

### Task 8: Accounts Repository + Tests

**Files:**

- Create: `apps/api/src/app/modules/accounts/accounts.repository.ts`
- Create: `apps/api/test/unit/accounts/accounts.repository.spec.ts`

- [ ] **Step 1: Write failing test**

```typescript
// apps/api/test/unit/accounts/accounts.repository.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AccountsRepository } from '../../../src/app/modules/accounts/accounts.repository';

const mockDb = { select: vi.fn(), execute: vi.fn() };

describe('AccountsRepository', () => {
  let repo: AccountsRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repo = new AccountsRepository(mockDb as any);
  });

  it('findAll returns paginated accounts', async () => {
    mockDb.execute.mockResolvedValue([
      {
        platform_author_id: 'abc',
        automation_score: 0.7,
        coordination_score: 0.5,
        observation_count: 10,
      },
    ]);
    const result = await repo.findAll({
      page: 1,
      limit: 20,
      sort: 'automation_score',
      order: 'desc',
    });
    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toHaveProperty('automation_score');
  });

  it('findById returns single account', async () => {
    mockDb.execute.mockResolvedValue([{ platform_author_id: 'abc', automation_score: 0.7 }]);
    const result = await repo.findById('abc');
    expect(result).toHaveProperty('platform_author_id', 'abc');
  });

  it('findById returns null for nonexistent account', async () => {
    mockDb.execute.mockResolvedValue([]);
    const result = await repo.findById('nonexistent');
    expect(result).toBeNull();
  });

  it('getScoreHistory returns snapshots for account', async () => {
    mockDb.execute.mockResolvedValue([
      { automation_score: 0.5, coordination_score: 0.3, computed_at: '2026-05-18T10:00:00Z' },
    ]);
    const result = await repo.getScoreHistory('abc');
    expect(result).toHaveLength(1);
    expect(result[0]).toHaveProperty('automation_score');
    expect(result[0]).toHaveProperty('computed_at');
  });

  it('getEdges returns edges for account', async () => {
    mockDb.execute.mockResolvedValue([
      { source_author_id: 'abc', target_author_id: 'def', edge_type: 'co_timing', weight: 1.0 },
    ]);
    const result = await repo.getEdges('abc');
    expect(result).toHaveLength(1);
    expect(result[0]).toHaveProperty('edge_type', 'co_timing');
  });

  it('getObservations returns observations for account', async () => {
    mockDb.execute.mockResolvedValue([
      { observation_id: 'obs-1', platform_post_id: 'post-1', created_at: '2026-05-18T10:00:00Z' },
    ]);
    const result = await repo.getObservations('abc', { page: 1, limit: 20 });
    expect(result.data).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/api/test/unit/accounts/accounts.repository.spec.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement repository**

```typescript
// apps/api/src/app/modules/accounts/accounts.repository.ts
import { Injectable, Inject } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';

interface PaginationParams {
  page: number;
  limit: number;
  sort?: string;
  order?: 'asc' | 'desc';
  min_score?: number;
}

@Injectable()
export class AccountsRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async findAll(params: PaginationParams) {
    const { page, limit, sort = 'automation_score', order = 'desc', min_score } = params;
    const offset = (page - 1) * limit;
    const sortCol = ['automation_score', 'coordination_score', 'observation_count'].includes(sort)
      ? sort
      : 'automation_score';
    const sortDir = order === 'asc' ? sql`ASC` : sql`DESC`;
    const scoreFilter = min_score != null ? sql`AND automation_score >= ${min_score}` : sql``;

    const data = await this.db.execute(sql`
      SELECT platform_author_id, platform, automation_score, coordination_score,
             observation_count, first_seen_at, last_seen_at
      FROM accounts
      WHERE automation_score IS NOT NULL ${scoreFilter}
      ORDER BY ${sql.raw(sortCol)} ${sortDir} NULLS LAST
      LIMIT ${limit} OFFSET ${offset}
    `);

    const [countRow] = await this.db.execute(sql`
      SELECT COUNT(*)::int AS total FROM accounts
      WHERE automation_score IS NOT NULL ${scoreFilter}
    `);

    return { data: data as any[], meta: { total: (countRow as any).total, page, limit } };
  }

  async findById(platformAuthorId: string) {
    const rows = await this.db.execute(sql`
      SELECT * FROM accounts WHERE platform_author_id = ${platformAuthorId} LIMIT 1
    `);
    return (rows as any[])[0] ?? null;
  }

  async getObservations(platformAuthorId: string, params: { page: number; limit: number }) {
    const offset = (params.page - 1) * params.limit;
    const data = await this.db.execute(sql`
      SELECT observation_id, platform, platform_post_id, observed_at, obs_type,
             text_excerpt, likes, reposts, replies, views, created_at
      FROM observations
      WHERE platform_author_id = ${platformAuthorId}
      ORDER BY observed_at DESC
      LIMIT ${params.limit} OFFSET ${offset}
    `);
    return { data: data as any[] };
  }

  async getEdges(platformAuthorId: string) {
    const rows = await this.db.execute(sql`
      SELECT source_author_id, target_author_id, edge_type, weight, window_start, window_end
      FROM edges
      WHERE source_author_id = ${platformAuthorId}
         OR target_author_id = ${platformAuthorId}
      ORDER BY weight DESC
      LIMIT 100
    `);
    return rows as any[];
  }

  async getScoreHistory(platformAuthorId: string) {
    const rows = await this.db.execute(sql`
      SELECT automation_score, coordination_score, computed_at
      FROM account_score_snapshots
      WHERE platform_author_id = ${platformAuthorId}
      ORDER BY computed_at DESC
      LIMIT 200
    `);
    return rows as any[];
  }
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run apps/api/test/unit/accounts/accounts.repository.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/accounts/accounts.repository.ts apps/api/test/unit/accounts/accounts.repository.spec.ts
git commit -m "feat(api): add accounts repository with pagination, edges, score history"
```

---

### Task 9: Accounts Controller + Module

**Files:**

- Create: `apps/api/src/app/modules/accounts/accounts.controller.ts`
- Create: `apps/api/src/app/modules/accounts/accounts.module.ts`
- Create: `apps/api/test/unit/accounts/accounts.controller.spec.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Write failing controller test**

```typescript
// apps/api/test/unit/accounts/accounts.controller.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AccountsController } from '../../../src/app/modules/accounts/accounts.controller';

const mockRepo = {
  findAll: vi.fn(),
  findById: vi.fn(),
  getObservations: vi.fn(),
  getEdges: vi.fn(),
  getScoreHistory: vi.fn(),
};

describe('AccountsController', () => {
  let controller: AccountsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new AccountsController(mockRepo as any);
  });

  it('GET /accounts returns paginated list', async () => {
    const data = { data: [{ platform_author_id: 'abc' }], meta: { total: 1, page: 1, limit: 20 } };
    mockRepo.findAll.mockResolvedValue(data);
    const result = await controller.findAll({
      page: '1',
      limit: '20',
      sort: 'automation_score',
      order: 'desc',
    });
    expect(result).toEqual(data);
  });

  it('GET /accounts/:id returns account detail', async () => {
    mockRepo.findById.mockResolvedValue({ platform_author_id: 'abc', automation_score: 0.7 });
    const result = await controller.findById('abc');
    expect(result).toHaveProperty('platform_author_id', 'abc');
  });

  it('GET /accounts/:id returns 404 for nonexistent', async () => {
    mockRepo.findById.mockResolvedValue(null);
    await expect(controller.findById('nope')).rejects.toThrow();
  });

  it('GET /accounts/:id/score-history returns snapshots', async () => {
    const data = [{ automation_score: 0.5, computed_at: '2026-05-18T10:00:00Z' }];
    mockRepo.getScoreHistory.mockResolvedValue(data);
    expect(await controller.getScoreHistory('abc')).toEqual(data);
  });
});
```

- [ ] **Step 2: Implement controller**

```typescript
// apps/api/src/app/modules/accounts/accounts.controller.ts
import { Controller, Get, Param, Query, NotFoundException } from '@nestjs/common';
import { AccountsRepository } from './accounts.repository';

@Controller({ path: 'accounts', version: '1' })
export class AccountsController {
  constructor(private readonly repo: AccountsRepository) {}

  @Get()
  findAll(
    @Query()
    query: {
      page?: string;
      limit?: string;
      sort?: string;
      order?: string;
      min_score?: string;
    }
  ) {
    return this.repo.findAll({
      page: parseInt(query.page ?? '1', 10),
      limit: Math.min(parseInt(query.limit ?? '20', 10), 100),
      sort: query.sort,
      order: (query.order as 'asc' | 'desc') ?? 'desc',
      min_score: query.min_score ? parseFloat(query.min_score) : undefined,
    });
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    const account = await this.repo.findById(id);
    if (!account) throw new NotFoundException(`Account ${id} not found`);
    return account;
  }

  @Get(':id/observations')
  getObservations(@Param('id') id: string, @Query() query: { page?: string; limit?: string }) {
    return this.repo.getObservations(id, {
      page: parseInt(query.page ?? '1', 10),
      limit: Math.min(parseInt(query.limit ?? '20', 10), 100),
    });
  }

  @Get(':id/edges')
  getEdges(@Param('id') id: string) {
    return this.repo.getEdges(id);
  }

  @Get(':id/score-history')
  getScoreHistory(@Param('id') id: string) {
    return this.repo.getScoreHistory(id);
  }
}
```

- [ ] **Step 3: Create module and register**

```typescript
// apps/api/src/app/modules/accounts/accounts.module.ts
import { Module } from '@nestjs/common';
import { AccountsController } from './accounts.controller';
import { AccountsRepository } from './accounts.repository';

@Module({
  controllers: [AccountsController],
  providers: [AccountsRepository],
})
export class AccountsModule {}
```

Add `AccountsModule` to `apps/api/src/app.module.ts` imports.

- [ ] **Step 4: Run tests**

Run: `npx vitest run apps/api/test/unit/accounts/`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/accounts/ apps/api/test/unit/accounts/ apps/api/src/app.module.ts
git commit -m "feat(api): add accounts controller with list, detail, observations, edges, score-history"
```

---

### Task 10: Alerts Repository + Tests

**Files:**

- Create: `apps/api/src/app/modules/alerts/alerts.repository.ts`
- Create: `apps/api/test/unit/alerts/alerts.repository.spec.ts`

- [ ] **Step 1: Write failing test**

```typescript
// apps/api/test/unit/alerts/alerts.repository.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AlertsRepository } from '../../../src/app/modules/alerts/alerts.repository';

const mockDb = { execute: vi.fn() };

describe('AlertsRepository', () => {
  let repo: AlertsRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repo = new AlertsRepository(mockDb as any);
  });

  it('findAll returns paginated alerts', async () => {
    mockDb.execute.mockResolvedValue([
      {
        alert_id: 'a1',
        type: 'score_threshold',
        severity: 'high',
        title: 'test',
        created_at: '2026-05-18T10:00:00Z',
      },
    ]);
    const result = await repo.findAll({ page: 1, limit: 20 });
    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toHaveProperty('severity', 'high');
  });

  it('acknowledge sets acknowledged_at and acknowledged_by', async () => {
    mockDb.execute.mockResolvedValue([{ alert_id: 'a1', acknowledged_at: '2026-05-18T10:00:00Z' }]);
    const result = await repo.acknowledge('a1', 'user-1');
    expect(result).toHaveProperty('acknowledged_at');
  });

  it('dismiss sets dismissed_at and dismissed_by', async () => {
    mockDb.execute.mockResolvedValue([{ alert_id: 'a1', dismissed_at: '2026-05-18T10:00:00Z' }]);
    const result = await repo.dismiss('a1', 'user-1');
    expect(result).toHaveProperty('dismissed_at');
  });
});
```

- [ ] **Step 2: Implement repository**

```typescript
// apps/api/src/app/modules/alerts/alerts.repository.ts
import { Injectable, Inject } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';

@Injectable()
export class AlertsRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async findAll(params: { page: number; limit: number; severity?: string; type?: string }) {
    const { page, limit, severity, type } = params;
    const offset = (page - 1) * limit;
    const severityFilter = severity ? sql`AND severity = ${severity}` : sql``;
    const typeFilter = type ? sql`AND type = ${type}` : sql``;

    const data = await this.db.execute(sql`
      SELECT alert_id, type, severity, title, body, account_id, campaign_id,
             created_at, acknowledged_at, dismissed_at
      FROM alerts
      WHERE dismissed_at IS NULL ${severityFilter} ${typeFilter}
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `);

    const [countRow] = await this.db.execute(sql`
      SELECT COUNT(*)::int AS total FROM alerts
      WHERE dismissed_at IS NULL ${severityFilter} ${typeFilter}
    `);

    return { data: data as any[], meta: { total: (countRow as any).total, page, limit } };
  }

  async acknowledge(alertId: string, userId: string) {
    const [row] = await this.db.execute(sql`
      UPDATE alerts SET acknowledged_at = now(), acknowledged_by = ${userId}::uuid
      WHERE alert_id = ${alertId}::uuid
      RETURNING alert_id, acknowledged_at
    `);
    return row as any;
  }

  async dismiss(alertId: string, userId: string) {
    const [row] = await this.db.execute(sql`
      UPDATE alerts SET dismissed_at = now(), dismissed_by = ${userId}::uuid
      WHERE alert_id = ${alertId}::uuid
      RETURNING alert_id, dismissed_at
    `);
    return row as any;
  }
}
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run apps/api/test/unit/alerts/alerts.repository.spec.ts`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/alerts/alerts.repository.ts apps/api/test/unit/alerts/alerts.repository.spec.ts
git commit -m "feat(api): add alerts repository with pagination, acknowledge, dismiss"
```

---

### Task 11: Alerts Controller + Module

**Files:**

- Create: `apps/api/src/app/modules/alerts/alerts.controller.ts`
- Create: `apps/api/src/app/modules/alerts/alerts.module.ts`
- Create: `apps/api/test/unit/alerts/alerts.controller.spec.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Write failing controller test**

```typescript
// apps/api/test/unit/alerts/alerts.controller.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AlertsController } from '../../../src/app/modules/alerts/alerts.controller';

const mockRepo = {
  findAll: vi.fn(),
  acknowledge: vi.fn(),
  dismiss: vi.fn(),
};

describe('AlertsController', () => {
  let controller: AlertsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new AlertsController(mockRepo as any);
  });

  it('GET /alerts returns paginated list', async () => {
    const data = { data: [{ alert_id: 'a1' }], meta: { total: 1, page: 1, limit: 20 } };
    mockRepo.findAll.mockResolvedValue(data);
    expect(await controller.findAll({})).toEqual(data);
  });

  it('POST /alerts/:id/acknowledge returns updated alert', async () => {
    mockRepo.acknowledge.mockResolvedValue({
      alert_id: 'a1',
      acknowledged_at: '2026-05-18T10:00:00Z',
    });
    const result = await controller.acknowledge('a1', { user: { sub: 'user-1' } } as any);
    expect(result).toHaveProperty('acknowledged_at');
    expect(mockRepo.acknowledge).toHaveBeenCalledWith('a1', 'user-1');
  });

  it('POST /alerts/:id/dismiss returns updated alert', async () => {
    mockRepo.dismiss.mockResolvedValue({ alert_id: 'a1', dismissed_at: '2026-05-18T10:00:00Z' });
    const result = await controller.dismiss('a1', { user: { sub: 'user-1' } } as any);
    expect(result).toHaveProperty('dismissed_at');
  });
});
```

- [ ] **Step 2: Implement controller and module**

```typescript
// apps/api/src/app/modules/alerts/alerts.controller.ts
import { Controller, Get, Post, Param, Query, Request } from '@nestjs/common';
import { AlertsRepository } from './alerts.repository';

@Controller({ path: 'alerts', version: '1' })
export class AlertsController {
  constructor(private readonly repo: AlertsRepository) {}

  @Get()
  findAll(@Query() query: { page?: string; limit?: string; severity?: string; type?: string }) {
    return this.repo.findAll({
      page: parseInt(query.page ?? '1', 10),
      limit: Math.min(parseInt(query.limit ?? '20', 10), 100),
      severity: query.severity,
      type: query.type,
    });
  }

  @Post(':id/acknowledge')
  acknowledge(@Param('id') id: string, @Request() req: any) {
    return this.repo.acknowledge(id, req.user.sub);
  }

  @Post(':id/dismiss')
  dismiss(@Param('id') id: string, @Request() req: any) {
    return this.repo.dismiss(id, req.user.sub);
  }
}
```

```typescript
// apps/api/src/app/modules/alerts/alerts.module.ts
import { Module } from '@nestjs/common';
import { AlertsController } from './alerts.controller';
import { AlertsRepository } from './alerts.repository';

@Module({
  controllers: [AlertsController],
  providers: [AlertsRepository],
})
export class AlertsModule {}
```

Add `AlertsModule` to `apps/api/src/app.module.ts` imports.

- [ ] **Step 3: Run tests**

Run: `npx vitest run apps/api/test/unit/alerts/`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/alerts/ apps/api/test/unit/alerts/ apps/api/src/app.module.ts
git commit -m "feat(api): add alerts controller with list, acknowledge, dismiss endpoints"
```

---

### Task 12: Network Repository + Controller + Module

**Files:**

- Create: `apps/api/src/app/modules/network/network.repository.ts`
- Create: `apps/api/src/app/modules/network/network.controller.ts`
- Create: `apps/api/src/app/modules/network/network.module.ts`
- Create: `apps/api/test/unit/network/network.controller.spec.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Write failing test**

```typescript
// apps/api/test/unit/network/network.controller.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NetworkController } from '../../../src/app/modules/network/network.controller';

const mockRepo = { getGraph: vi.fn() };

describe('NetworkController', () => {
  let controller: NetworkController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new NetworkController(mockRepo as any);
  });

  it('GET /network/graph returns nodes and edges', async () => {
    const graph = {
      nodes: [{ id: 'abc', automation_score: 0.7, coordination_score: 0.5 }],
      edges: [{ source: 'abc', target: 'def', type: 'co_timing', weight: 1.0 }],
    };
    mockRepo.getGraph.mockResolvedValue(graph);
    const result = await controller.getGraph({});
    expect(result.nodes).toHaveLength(1);
    expect(result.edges).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Implement repository**

```typescript
// apps/api/src/app/modules/network/network.repository.ts
import { Injectable, Inject } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';

@Injectable()
export class NetworkRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async getGraph(params: { min_weight?: number; hours?: number; limit?: number }) {
    const minWeight = params.min_weight ?? 0.5;
    const hours = params.hours ?? 24;
    const limit = Math.min(params.limit ?? 500, 2000);

    const edges = await this.db.execute(sql`
      SELECT source_author_id AS source, target_author_id AS target,
             edge_type AS type, weight, window_start, window_end
      FROM edges
      WHERE weight >= ${minWeight}
        AND window_start > now() - make_interval(hours => ${hours})
      ORDER BY weight DESC
      LIMIT ${limit}
    `);

    const authorIds = new Set<string>();
    for (const e of edges as any[]) {
      authorIds.add(e.source);
      authorIds.add(e.target);
    }

    if (authorIds.size === 0) return { nodes: [], edges: edges as any[] };

    const idList = Array.from(authorIds);
    const nodes = await this.db.execute(sql`
      SELECT platform_author_id AS id, platform, automation_score, coordination_score, observation_count
      FROM accounts
      WHERE platform_author_id = ANY(${idList})
    `);

    return { nodes: nodes as any[], edges: edges as any[] };
  }
}
```

- [ ] **Step 3: Implement controller and module**

```typescript
// apps/api/src/app/modules/network/network.controller.ts
import { Controller, Get, Query } from '@nestjs/common';
import { NetworkRepository } from './network.repository';

@Controller({ path: 'network', version: '1' })
export class NetworkController {
  constructor(private readonly repo: NetworkRepository) {}

  @Get('graph')
  getGraph(@Query() query: { min_weight?: string; hours?: string; limit?: string }) {
    return this.repo.getGraph({
      min_weight: query.min_weight ? parseFloat(query.min_weight) : undefined,
      hours: query.hours ? parseInt(query.hours, 10) : undefined,
      limit: query.limit ? parseInt(query.limit, 10) : undefined,
    });
  }
}
```

```typescript
// apps/api/src/app/modules/network/network.module.ts
import { Module } from '@nestjs/common';
import { NetworkController } from './network.controller';
import { NetworkRepository } from './network.repository';

@Module({
  controllers: [NetworkController],
  providers: [NetworkRepository],
})
export class NetworkModule {}
```

Add `NetworkModule` to `apps/api/src/app.module.ts` imports.

- [ ] **Step 4: Run tests**

Run: `npx vitest run apps/api/test/unit/network/`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app/modules/network/ apps/api/test/unit/network/ apps/api/src/app.module.ts
git commit -m "feat(api): add network controller with global graph endpoint"
```

---

### Task 13: Materialized View Refresh Cron Job

**Files:**

- Modify: `apps/api/src/app/modules/stats/stats.module.ts`
- Modify: `apps/api/src/app/modules/stats/stats.repository.ts`

- [ ] **Step 1: Add refresh method to stats repository**

Add to `apps/api/src/app/modules/stats/stats.repository.ts`:

```typescript
async refreshMaterializedViews(): Promise<void> {
  await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_throughput_hourly`);
  await this.db.execute(sql`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_score_distribution`);
}
```

- [ ] **Step 2: Add cron job to stats module**

Update `apps/api/src/app/modules/stats/stats.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Injectable, Logger } from '@nestjs/common';
import { StatsController } from './stats.controller';
import { StatsRepository } from './stats.repository';

@Injectable()
export class MaterializedViewRefresher {
  private readonly logger = new Logger(MaterializedViewRefresher.name);

  constructor(private readonly repo: StatsRepository) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async refresh() {
    try {
      await this.repo.refreshMaterializedViews();
    } catch (err) {
      this.logger.error(`MV refresh failed: ${(err as Error).message}`);
    }
  }
}

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [StatsController],
  providers: [StatsRepository, MaterializedViewRefresher],
})
export class StatsModule {}
```

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/app/modules/stats/
git commit -m "feat(api): add materialized view refresh cron job (every 60s)"
```

---

### Task 14: Typecheck + Integration Verification

- [ ] **Step 1: Run typechecks**

```bash
npx tsc --noEmit -p apps/api/tsconfig.json
npx tsc --noEmit -p apps/analysis-pipeline/tsconfig.json
```

Expected: Both pass with 0 errors

- [ ] **Step 2: Run all API tests**

```bash
npx vitest run --config apps/api/vitest.config.ts
```

Expected: All tests pass

- [ ] **Step 3: Run analysis pipeline tests**

```bash
npx vitest run --config apps/analysis-pipeline/vitest.config.ts
```

Expected: All tests pass

- [ ] **Step 4: Rebuild and restart Docker services**

```bash
docker compose -f docker-compose.dev.yml down
docker compose -f docker-compose.dev.yml up -d
```

Wait for services to be healthy, then test the new endpoints:

```bash
curl -s http://localhost:3000/v1/stats/overview | python3 -m json.tool
curl -s http://localhost:3000/v1/accounts?limit=3 | python3 -m json.tool
curl -s http://localhost:3000/v1/alerts?limit=3 | python3 -m json.tool
curl -s "http://localhost:3000/v1/network/graph?hours=24&min_weight=0.5" | python3 -m json.tool
```

Expected: All return JSON with real data from the pipeline

- [ ] **Step 5: Commit final state**

```bash
git add -A
git commit -m "feat(api): complete data layer and API endpoints for dashboard"
```
