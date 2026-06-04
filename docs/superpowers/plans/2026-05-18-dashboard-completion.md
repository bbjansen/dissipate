# Dashboard Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete all remaining features from the 2026-05-18 dashboard design spec: API filter gaps, WebSocket real-time integration, missing UI components, role-based access control, and Grafana ops dashboards.

**Architecture:** Five phases of work ordered by dependency: backend API gaps first (frontend already sends params the API ignores), then WebSocket infrastructure for all dashboard pages, then missing UI components that depend on those APIs, then cross-cutting role-based access control, and finally Grafana dashboards. Each phase builds on the previous.

**Tech Stack:** NestJS 10, Drizzle ORM 0.44.2, PostgreSQL (TimescaleDB), Vitest, Next.js 14, TanStack Query 5, Socket.IO 4.7.5, Sigma 3.0.0, Grafana 11.1, Prometheus 2.53

---

## File Structure

### API — Create

- `apps/api/src/app/modules/auth/guards/role.guard.ts` — JWT role-checking guard
- `apps/api/src/app/modules/auth/decorators/roles.decorator.ts` — `@Roles()` decorator
- `apps/api/test/unit/auth/role.guard.spec.ts` — role guard tests

### API — Modify

- `apps/api/src/app/modules/accounts/accounts.controller.ts` — add `platform`, `min_coordination_score` query params
- `apps/api/src/app/modules/accounts/accounts.repository.ts` — add `platform`, `min_coordination_score` filters
- `apps/api/test/unit/accounts/accounts.controller.spec.ts` — extend with new filter tests
- `apps/api/test/unit/accounts/accounts.repository.spec.ts` — extend with new filter tests
- `apps/api/src/app/modules/alerts/alerts.controller.ts` — add `since` query param
- `apps/api/src/app/modules/alerts/alerts.repository.ts` — add `since` date filter
- `apps/api/test/unit/alerts/alerts.controller.spec.ts` — extend with since filter test
- `apps/api/test/unit/alerts/alerts.repository.spec.ts` — extend with since filter test
- `apps/api/src/app/modules/stats/stats.controller.ts` — add `getCollectorHealth` endpoint
- `apps/api/src/app/modules/stats/stats.repository.ts` — add `open_campaigns` to overview, add `getCollectorHealth` method
- `apps/api/test/unit/stats/stats.controller.spec.ts` — extend with collector-health test
- `apps/api/test/unit/stats/stats.repository.spec.ts` — extend with collector-health and open_campaigns tests
- `libs/domain/auth/jwt-payload.interface.ts` — add `public` role

### Dashboard — Create

- `apps/dashboard/src/shared/providers/SocketProvider.tsx` — global socket context + connection state
- `apps/dashboard/src/shared/hooks/useSocket.hook.ts` — `useSocket()`, `useSocketEvent()`, `useSocketRoom()` hooks
- `apps/dashboard/src/shared/components/ConnectionStatusIndicator.tsx` — green/amber/red dot in nav
- `apps/dashboard/src/features/home/CollectorHealthSummary.tsx` — trust tier bar chart
- `apps/dashboard/src/features/accounts/AccountNetworkMini.tsx` — 1-hop Sigma.js mini graph
- `apps/dashboard/src/shared/components/RoleGate.tsx` — conditional rendering by role

### Dashboard — Modify

- `apps/dashboard/src/app/layout.tsx` — wrap with SocketProvider, add ConnectionStatusIndicator
- `apps/dashboard/src/app/page.tsx` — add CollectorHealthSummary, wire socket invalidation
- `apps/dashboard/src/app/alerts/page.tsx` — wire socket invalidation for new alerts
- `apps/dashboard/src/app/accounts/[id]/page.tsx` — add AccountNetworkMini, wire socket for score updates
- `apps/dashboard/src/features/home/hooks/useStats.ts` — add `useCollectorHealth` hook, update OverviewStats type
- `apps/dashboard/src/shared/types/socket.types.ts` — add `AlertCreatedPayload`, `AccountScorePayload` types

### Grafana — Create

- `infra/grafana/dashboards/queue-health.json`
- `infra/grafana/dashboards/worker-performance.json`
- `infra/grafana/dashboards/database.json`
- `infra/grafana/dashboards/redis.json`

### Prometheus — Modify

- `infra/prometheus/prometheus.yml` — add API scrape target for worker metrics

---

## Phase 1 — API Filter Gaps

### Task 1: Add `platform` and `min_coordination_score` filters to accounts API

The dashboard already sends `platform` and `min_coordination_score` query params but the API ignores them.

**Files:**

- Modify: `apps/api/src/app/modules/accounts/accounts.controller.ts`
- Modify: `apps/api/src/app/modules/accounts/accounts.repository.ts`
- Modify: `apps/api/test/unit/accounts/accounts.controller.spec.ts`
- Modify: `apps/api/test/unit/accounts/accounts.repository.spec.ts`

- [ ] **Step 1: Write failing controller test for new query params**

Add to `apps/api/test/unit/accounts/accounts.controller.spec.ts` inside the existing `describe`:

```typescript
it('findAll passes platform and min_coordination_score to repo', async () => {
  const response = { data: [], meta: { total: 0, page: 1, limit: 25 } };
  mockRepo.findAll.mockResolvedValue(response);

  const result = await controller.findAll(
    1,
    25,
    'automation_score',
    'desc',
    '0.5',
    '0.3',
    'x_twitter'
  );

  expect(mockRepo.findAll).toHaveBeenCalledWith({
    page: 1,
    limit: 25,
    sort: 'automation_score',
    order: 'desc',
    min_score: 0.5,
    min_coordination_score: 0.3,
    platform: 'x_twitter',
  });
  expect(result).toEqual(response);
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/api && npx vitest run test/unit/accounts/accounts.controller.spec.ts
```

Expected: FAIL — `findAll` doesn't accept 7 arguments.

- [ ] **Step 3: Update controller to accept new params**

In `apps/api/src/app/modules/accounts/accounts.controller.ts`, update the `findAll` method:

```typescript
@Get()
findAll(
  @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
  @Query('sort') sort?: string,
  @Query('order') order?: string,
  @Query('min_score') minScore?: string,
  @Query('min_coordination_score') minCoordinationScore?: string,
  @Query('platform') platform?: string,
) {
  return this.repo.findAll({
    page,
    limit,
    sort: sort as any,
    order: order as any,
    ...(minScore !== undefined ? { min_score: parseFloat(minScore) } : {}),
    ...(minCoordinationScore !== undefined ? { min_coordination_score: parseFloat(minCoordinationScore) } : {}),
    ...(platform !== undefined ? { platform } : {}),
  });
}
```

- [ ] **Step 4: Write failing repository test for new filters**

Add to `apps/api/test/unit/accounts/accounts.repository.spec.ts` inside the existing `describe`:

```typescript
describe('findAll', () => {
  it('applies platform filter when provided', async () => {
    const chain: any = {};
    chain.select = vi.fn().mockReturnValue(chain);
    chain.from = vi.fn().mockReturnValue(chain);
    chain.where = vi.fn().mockReturnValue(chain);
    chain.orderBy = vi.fn().mockReturnValue(chain);
    chain.limit = vi.fn().mockReturnValue(chain);
    chain.offset = vi.fn().mockResolvedValue([]);

    mockDb = { select: chain.select };
    repo = new AccountsRepository(mockDb);

    await repo.findAll({ platform: 'x_twitter' });

    expect(chain.where).toHaveBeenCalled();
  });

  it('applies min_coordination_score filter when provided', async () => {
    const chain: any = {};
    chain.select = vi.fn().mockReturnValue(chain);
    chain.from = vi.fn().mockReturnValue(chain);
    chain.where = vi.fn().mockReturnValue(chain);
    chain.orderBy = vi.fn().mockReturnValue(chain);
    chain.limit = vi.fn().mockReturnValue(chain);
    chain.offset = vi.fn().mockResolvedValue([]);

    mockDb = { select: chain.select };
    repo = new AccountsRepository(mockDb);

    await repo.findAll({ min_coordination_score: 0.5 });

    expect(chain.where).toHaveBeenCalled();
  });
});
```

- [ ] **Step 5: Update repository to support new filters**

In `apps/api/src/app/modules/accounts/accounts.repository.ts`, update the `FindAllParams` interface and `findAll` method:

```typescript
export interface FindAllParams {
  page?: number;
  limit?: number;
  sort?: 'automation_score' | 'coordination_score' | 'observation_count';
  order?: 'asc' | 'desc';
  min_score?: number;
  min_coordination_score?: number;
  platform?: string;
}
```

In the `findAll` method body, replace the conditions block:

```typescript
const conditions: any[] = [];
if (params.min_score !== undefined) {
  conditions.push(gte(accounts.automation_score, params.min_score));
}
if (params.min_coordination_score !== undefined) {
  conditions.push(gte(accounts.coordination_score, params.min_coordination_score));
}
if (params.platform !== undefined) {
  conditions.push(eq(accounts.platform, params.platform));
}

const where =
  conditions.length > 0
    ? conditions.length === 1
      ? conditions[0]
      : and(...conditions)
    : undefined;

const baseQuery = where
  ? this.db.select().from(accounts).where(where)
  : this.db.select().from(accounts);
```

Add `and` to the drizzle-orm import:

```typescript
import { sql, eq, or, gte, asc, desc, and } from 'drizzle-orm';
```

Also update the count query to use the same `where`:

```typescript
const [countRow] = where
  ? await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(accounts)
      .where(where)
  : await this.db.select({ count: sql<number>`count(*)::int` }).from(accounts);
```

- [ ] **Step 6: Run all accounts tests**

```bash
cd apps/api && npx vitest run test/unit/accounts/
```

Expected: all tests PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/app/modules/accounts/ apps/api/test/unit/accounts/
git commit -m "feat(api): add platform and min_coordination_score filters to accounts endpoint"
```

---

### Task 2: Add `since` filter to alerts API

The alerts page sends a `since` ISO timestamp but the API ignores it.

**Files:**

- Modify: `apps/api/src/app/modules/alerts/alerts.controller.ts`
- Modify: `apps/api/src/app/modules/alerts/alerts.repository.ts`
- Modify: `apps/api/test/unit/alerts/alerts.controller.spec.ts`
- Modify: `apps/api/test/unit/alerts/alerts.repository.spec.ts`

- [ ] **Step 1: Write failing controller test**

Add to `apps/api/test/unit/alerts/alerts.controller.spec.ts`:

```typescript
it('findAll passes since param to repo', async () => {
  const response = { data: [], meta: { total: 0, page: 1, limit: 25 } };
  mockRepo.findAll.mockResolvedValue(response);

  const since = '2026-05-17T00:00:00.000Z';
  const result = await controller.findAll(1, 25, undefined, undefined, since);

  expect(mockRepo.findAll).toHaveBeenCalledWith({
    page: 1,
    limit: 25,
    since,
  });
  expect(result).toEqual(response);
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/api && npx vitest run test/unit/alerts/alerts.controller.spec.ts
```

Expected: FAIL — `findAll` doesn't accept 5 arguments.

- [ ] **Step 3: Update controller**

In `apps/api/src/app/modules/alerts/alerts.controller.ts`, update the `findAll` method:

```typescript
@Get()
findAll(
  @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  @Query('limit', new DefaultValuePipe(25), ParseIntPipe) limit: number,
  @Query('severity') severity?: string,
  @Query('type') type?: string,
  @Query('since') since?: string,
) {
  return this.repo.findAll({
    page,
    limit,
    ...(severity !== undefined ? { severity } : {}),
    ...(type !== undefined ? { type } : {}),
    ...(since !== undefined ? { since } : {}),
  });
}
```

- [ ] **Step 4: Write failing repository test**

Add to `apps/api/test/unit/alerts/alerts.repository.spec.ts`:

```typescript
describe('findAll', () => {
  it('applies since filter when provided', async () => {
    const chain: any = {};
    chain.select = vi.fn().mockReturnValue(chain);
    chain.from = vi.fn().mockReturnValue(chain);
    chain.where = vi.fn().mockReturnValue(chain);
    chain.orderBy = vi.fn().mockReturnValue(chain);
    chain.limit = vi.fn().mockReturnValue(chain);
    chain.offset = vi.fn().mockResolvedValue([]);

    mockDb = { select: chain.select };
    repo = new AlertsRepository(mockDb);

    await repo.findAll({ since: '2026-05-17T00:00:00.000Z' });

    expect(chain.where).toHaveBeenCalled();
  });
});
```

- [ ] **Step 5: Update repository**

In `apps/api/src/app/modules/alerts/alerts.repository.ts`, update `FindAllParams`:

```typescript
export interface FindAllParams {
  page?: number;
  limit?: number;
  severity?: string;
  type?: string;
  since?: string;
}
```

Add `gte` to the drizzle-orm import:

```typescript
import { sql, eq, and, isNull, desc, gte } from 'drizzle-orm';
```

In the `findAll` method, add the since condition after existing filters:

```typescript
if (params.since) {
  conditions.push(gte(alerts.created_at, new Date(params.since)));
}
```

- [ ] **Step 6: Run all alerts tests**

```bash
cd apps/api && npx vitest run test/unit/alerts/
```

Expected: all tests PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/app/modules/alerts/ apps/api/test/unit/alerts/
git commit -m "feat(api): add since date filter to alerts endpoint"
```

---

### Task 3: Add `open_campaigns` to stats overview and `/v1/stats/collector-health` endpoint

The overview response is missing `open_campaigns`. The home page needs a collector health endpoint for the CollectorHealthSummary component.

**Files:**

- Modify: `apps/api/src/app/modules/stats/stats.controller.ts`
- Modify: `apps/api/src/app/modules/stats/stats.repository.ts`
- Modify: `apps/api/test/unit/stats/stats.controller.spec.ts`
- Modify: `apps/api/test/unit/stats/stats.repository.spec.ts`

- [ ] **Step 1: Write failing controller test for collector-health**

Add to `apps/api/test/unit/stats/stats.controller.spec.ts`:

```typescript
it('getCollectorHealth delegates to repo.getCollectorHealth', async () => {
  const health = [
    { trust_tier: 'verified', count: 8, avg_trust_score: 0.92 },
    { trust_tier: 'unverified', count: 3, avg_trust_score: 0.45 },
  ];
  mockRepo.getCollectorHealth = vi.fn().mockResolvedValue(health);

  const result = await controller.getCollectorHealth();

  expect(mockRepo.getCollectorHealth).toHaveBeenCalledOnce();
  expect(result).toEqual(health);
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/api && npx vitest run test/unit/stats/stats.controller.spec.ts
```

Expected: FAIL — `controller.getCollectorHealth` is not a function.

- [ ] **Step 3: Write failing repository test for open_campaigns and collector-health**

Add to `apps/api/test/unit/stats/stats.repository.spec.ts`:

```typescript
it('getOverview includes open_campaigns field', async () => {
  const overview = {
    observations: 1200,
    accounts: 340,
    edges: 890,
    active_collectors: 12,
    alerts_24h: 5,
    open_campaigns: 7,
  };
  mockExecute.mockResolvedValue({ rows: [overview] });

  const result = await repo.getOverview();

  expect(result).toHaveProperty('open_campaigns');
  expect(result.open_campaigns).toBe(7);
});

it('getCollectorHealth executes SQL and returns rows', async () => {
  const rows = [
    { trust_tier: 'verified', count: 8, avg_trust_score: 0.92 },
    { trust_tier: 'unverified', count: 3, avg_trust_score: 0.45 },
  ];
  mockExecute.mockResolvedValue({ rows });

  const result = await repo.getCollectorHealth();

  expect(mockExecute).toHaveBeenCalled();
  expect(result).toEqual(rows);
});
```

- [ ] **Step 4: Update repository — add open_campaigns to overview SQL and add getCollectorHealth**

In `apps/api/src/app/modules/stats/stats.repository.ts`:

Update `getOverview` return type and SQL:

```typescript
async getOverview(): Promise<{
  observations: number;
  accounts: number;
  edges: number;
  active_collectors: number;
  alerts_24h: number;
  open_campaigns: number;
}> {
  const result = await this.db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM observations)       AS observations,
      (SELECT count(*)::int FROM accounts)            AS accounts,
      (SELECT count(*)::int FROM edges)               AS edges,
      (SELECT count(*)::int FROM collectors
       WHERE active = true)                           AS active_collectors,
      (SELECT count(*)::int FROM alerts
       WHERE created_at >= now() - interval '24 hours') AS alerts_24h,
      (SELECT count(*)::int FROM campaigns
       WHERE state NOT IN ('retracted', 'archived'))  AS open_campaigns
  `);
  return result.rows[0] as any;
}
```

Add `getCollectorHealth` method:

```typescript
async getCollectorHealth(): Promise<Array<{
  trust_tier: string;
  count: number;
  avg_trust_score: number;
}>> {
  const result = await this.db.execute(sql`
    SELECT
      trust_tier,
      count(*)::int AS count,
      round(avg(trust_score)::numeric, 3)::real AS avg_trust_score
    FROM collectors
    WHERE active = true AND deleted_at IS NULL
    GROUP BY trust_tier
    ORDER BY trust_tier
  `);
  return result.rows as any;
}
```

- [ ] **Step 5: Update controller — add collector-health endpoint**

In `apps/api/src/app/modules/stats/stats.controller.ts`:

```typescript
@Get('collector-health')
getCollectorHealth() {
  return this.repo.getCollectorHealth();
}
```

- [ ] **Step 6: Run all stats tests**

```bash
cd apps/api && npx vitest run test/unit/stats/
```

Expected: all tests PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/app/modules/stats/ apps/api/test/unit/stats/
git commit -m "feat(api): add open_campaigns to stats overview and collector-health endpoint"
```

---

## Phase 2 — Real-Time WebSocket Integration

### Task 4: Create SocketProvider and useSocket hooks

A global socket context that manages a single Socket.IO connection shared across all dashboard pages. Provides connection status and helpers for subscribing to rooms and events.

**Files:**

- Create: `apps/dashboard/src/shared/providers/SocketProvider.tsx`
- Create: `apps/dashboard/src/shared/hooks/useSocket.hook.ts`
- Modify: `apps/dashboard/src/shared/types/socket.types.ts`

- [ ] **Step 1: Add new socket event types**

In `apps/dashboard/src/shared/types/socket.types.ts`, append:

```typescript
export interface AlertCreatedPayload {
  alert_id: string;
  type: string;
  severity: string;
  title: string;
  account_id: string | null;
  created_at: string;
}

export interface AccountScoreUpdatedPayload {
  platform_author_id: string;
  automation_score: number;
  coordination_score: number;
  computed_at: string;
}

export type ConnectionStatus = 'connected' | 'connecting' | 'disconnected';
```

- [ ] **Step 2: Create SocketProvider**

Create `apps/dashboard/src/shared/providers/SocketProvider.tsx`:

```tsx
'use client';

import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ConnectionStatus } from '@/shared/types/socket.types';

export interface SocketContextValue {
  socket: Socket | null;
  status: ConnectionStatus;
}

export const SocketContext = createContext<SocketContextValue>({
  socket: null,
  status: 'disconnected',
});

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3002';

interface Props {
  children: ReactNode;
}

export function SocketProvider({ children }: Props) {
  const socketRef = useRef<Socket | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');

  useEffect(() => {
    const socket = io(WS_URL, {
      withCredentials: true,
      transports: ['websocket'],
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;

    socket.on('connect', () => setStatus('connected'));
    socket.on('disconnect', () => setStatus('disconnected'));
    socket.on('reconnect_attempt', () => setStatus('connecting'));

    setStatus('connecting');

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  return (
    <SocketContext.Provider value={{ socket: socketRef.current, status }}>
      {children}
    </SocketContext.Provider>
  );
}
```

- [ ] **Step 3: Create useSocket hooks**

Create `apps/dashboard/src/shared/hooks/useSocket.hook.ts`:

```typescript
'use client';

import { useContext, useEffect } from 'react';
import { SocketContext, type SocketContextValue } from '@/shared/providers/SocketProvider';

export function useSocket(): SocketContextValue {
  return useContext(SocketContext);
}

export function useSocketEvent<T = unknown>(event: string, handler: (payload: T) => void): void {
  const { socket } = useSocket();

  useEffect(() => {
    if (!socket) return;
    socket.on(event, handler);
    return () => {
      socket.off(event, handler);
    };
  }, [socket, event, handler]);
}

export function useSocketRoom(room: string): void {
  const { socket } = useSocket();

  useEffect(() => {
    if (!socket || !socket.connected) return;

    socket.emit('join', room);

    return () => {
      socket.emit('leave', room);
    };
  }, [socket, room]);
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/shared/providers/SocketProvider.tsx \
       apps/dashboard/src/shared/hooks/useSocket.hook.ts \
       apps/dashboard/src/shared/types/socket.types.ts
git commit -m "feat(dashboard): add SocketProvider context and useSocket hooks"
```

---

### Task 5: Wire socket subscriptions to home, alerts, and account detail pages

Each page subscribes to relevant rooms and invalidates TanStack Query caches when events arrive.

**Files:**

- Modify: `apps/dashboard/src/app/page.tsx`
- Modify: `apps/dashboard/src/app/alerts/page.tsx`
- Modify: `apps/dashboard/src/app/accounts/[id]/page.tsx`

- [ ] **Step 1: Wire home page socket events**

In `apps/dashboard/src/app/page.tsx`, add imports and socket wiring:

```tsx
'use client';

import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook';
import { KpiCardRow } from '@/features/home/KpiCardRow';
import { ThroughputSparkline } from '@/features/home/ThroughputSparkline';
import { ScoreDistributionChart } from '@/features/home/ScoreDistributionChart';
import { TopSuspiciousAccounts } from '@/features/home/TopSuspiciousAccounts';
import { RecentAlertsFeed } from '@/features/home/RecentAlertsFeed';

export default function HomePage() {
  const qc = useQueryClient();

  useSocketRoom('dashboard:overview');

  const handleNewAlert = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['alerts', 'recent'] });
    qc.invalidateQueries({ queryKey: ['stats', 'overview'] });
  }, [qc]);

  const handleScoreUpdate = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['accounts', 'top-suspicious'] });
    qc.invalidateQueries({ queryKey: ['stats', 'score-distribution'] });
  }, [qc]);

  useSocketEvent('new_alert', handleNewAlert);
  useSocketEvent('score_update', handleScoreUpdate);

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-xl font-bold text-white">Overview</h1>

      <KpiCardRow />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ThroughputSparkline />
        <ScoreDistributionChart />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TopSuspiciousAccounts />
        <RecentAlertsFeed />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Wire alerts page socket events**

In `apps/dashboard/src/app/alerts/page.tsx`, add socket wiring at the top of the component before existing hooks:

```tsx
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook';
```

Inside the `AlertsPage` component, after the existing hooks:

```tsx
useSocketRoom('alerts:all');

const handleNewAlert = useCallback(() => {
  queryClient.invalidateQueries({ queryKey: ['alerts'] });
}, [queryClient]);

useSocketEvent('new_alert', handleNewAlert);
```

Add `useCallback` to the react import and `useQueryClient` usage:

```tsx
import { useState, useMemo, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
```

Inside the component:

```tsx
const queryClient = useQueryClient();
```

- [ ] **Step 3: Wire account detail page socket events**

In `apps/dashboard/src/app/accounts/[id]/page.tsx`, add socket wiring:

```tsx
import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook';
import type { AccountScoreUpdatedPayload } from '@/shared/types/socket.types';
```

Inside the component, after `useAccountDetail`:

```tsx
const queryClient = useQueryClient();

useSocketRoom(`account:${id}`);

const handleScoreUpdate = useCallback(
  (payload: AccountScoreUpdatedPayload) => {
    if (payload.platform_author_id === id) {
      queryClient.invalidateQueries({ queryKey: ['account', id] });
      queryClient.invalidateQueries({ queryKey: ['account', id, 'score-history'] });
    }
  },
  [id, queryClient]
);

useSocketEvent('score_update', handleScoreUpdate);
```

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/app/page.tsx \
       apps/dashboard/src/app/alerts/page.tsx \
       apps/dashboard/src/app/accounts/\[id\]/page.tsx
git commit -m "feat(dashboard): wire WebSocket subscriptions to home, alerts, account detail pages"
```

---

### Task 6: Create ConnectionStatusIndicator and add to layout

A small colored dot in the top-right of the layout showing socket connection status: green = connected, amber = connecting, red = disconnected.

**Files:**

- Create: `apps/dashboard/src/shared/components/ConnectionStatusIndicator.tsx`
- Modify: `apps/dashboard/src/app/layout.tsx`

- [ ] **Step 1: Create ConnectionStatusIndicator**

Create `apps/dashboard/src/shared/components/ConnectionStatusIndicator.tsx`:

```tsx
'use client';

import { useSocket } from '@/shared/hooks/useSocket.hook';

const STATUS_CONFIG = {
  connected: { color: 'bg-green-500', label: 'Connected' },
  connecting: { color: 'bg-amber-500 animate-pulse', label: 'Connecting...' },
  disconnected: { color: 'bg-red-500', label: 'Disconnected' },
} as const;

export function ConnectionStatusIndicator() {
  const { status } = useSocket();
  const config = STATUS_CONFIG[status];

  return (
    <div className="flex items-center gap-2" title={config.label}>
      <span className={`inline-block h-2 w-2 rounded-full ${config.color}`} />
      <span className="text-xs text-gray-500">{config.label}</span>
    </div>
  );
}
```

- [ ] **Step 2: Wrap layout with SocketProvider and add indicator**

Replace `apps/dashboard/src/app/layout.tsx`:

```tsx
'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Toaster } from 'react-hot-toast';
import { SocketProvider } from '@/shared/providers/SocketProvider';
import { ConnectionStatusIndicator } from '@/shared/components/ConnectionStatusIndicator';
import '../globals.css';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      })
  );

  return (
    <html lang="en">
      <body className="bg-gray-950 text-gray-100 min-h-screen">
        <QueryClientProvider client={queryClient}>
          <SocketProvider>
            <nav className="flex items-center justify-between border-b border-gray-800 px-6 py-3">
              <span className="text-sm font-semibold text-gray-300">Dissipate</span>
              <ConnectionStatusIndicator />
            </nav>
            <main>{children}</main>
          </SocketProvider>
          <Toaster position="bottom-right" />
        </QueryClientProvider>
      </body>
    </html>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/shared/components/ConnectionStatusIndicator.tsx \
       apps/dashboard/src/app/layout.tsx
git commit -m "feat(dashboard): add ConnectionStatusIndicator and SocketProvider to layout"
```

---

## Phase 3 — Missing Components

### Task 7: Create CollectorHealthSummary component

Shows the distribution of collectors by trust tier as a horizontal stacked bar. Uses the `/v1/stats/collector-health` endpoint from Task 3.

**Files:**

- Modify: `apps/dashboard/src/features/home/hooks/useStats.ts`
- Create: `apps/dashboard/src/features/home/CollectorHealthSummary.tsx`
- Modify: `apps/dashboard/src/app/page.tsx`

- [ ] **Step 1: Add useCollectorHealth hook and update OverviewStats**

In `apps/dashboard/src/features/home/hooks/useStats.ts`, update the `OverviewStats` interface:

```typescript
export interface OverviewStats {
  observations: number;
  accounts: number;
  edges: number;
  active_collectors: number;
  alerts_24h: number;
  open_campaigns: number;
}
```

Add at the bottom of the file:

```typescript
export interface CollectorHealthBucket {
  trust_tier: string;
  count: number;
  avg_trust_score: number;
}

export function useCollectorHealth() {
  return useQuery<CollectorHealthBucket[]>({
    queryKey: ['stats', 'collector-health'],
    queryFn: () => apiClient<CollectorHealthBucket[]>('/stats/collector-health'),
    staleTime: 60_000,
  });
}
```

- [ ] **Step 2: Create CollectorHealthSummary component**

Create `apps/dashboard/src/features/home/CollectorHealthSummary.tsx`:

```tsx
'use client';

import { useCollectorHealth, type CollectorHealthBucket } from './hooks/useStats';

const TIER_COLORS: Record<string, string> = {
  verified: 'bg-green-500',
  trusted: 'bg-blue-500',
  unverified: 'bg-amber-500',
  probation: 'bg-red-500',
};

const DEFAULT_COLOR = 'bg-gray-500';

function TierBar({ buckets, total }: { buckets: CollectorHealthBucket[]; total: number }) {
  if (total === 0) return <div className="h-3 rounded-full bg-gray-800" />;

  return (
    <div className="flex h-3 overflow-hidden rounded-full">
      {buckets.map((b) => {
        const pct = (b.count / total) * 100;
        if (pct === 0) return null;
        return (
          <div
            key={b.trust_tier}
            className={TIER_COLORS[b.trust_tier] ?? DEFAULT_COLOR}
            style={{ width: `${pct}%` }}
            title={`${b.trust_tier}: ${b.count} (${pct.toFixed(0)}%)`}
          />
        );
      })}
    </div>
  );
}

export function CollectorHealthSummary() {
  const { data, isLoading, isError } = useCollectorHealth();

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Collector Health</h2>
        <div className="h-3 animate-pulse rounded-full bg-gray-800" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Collector Health</h2>
        <p className="text-sm text-red-400">Failed to load collector data.</p>
      </div>
    );
  }

  const total = data.reduce((sum, b) => sum + b.count, 0);

  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
      <h2 className="text-sm font-medium text-gray-400 mb-4">Collector Health</h2>

      <TierBar buckets={data} total={total} />

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {data.map((b) => (
          <div key={b.trust_tier} className="text-center">
            <p className="text-lg font-bold text-white">{b.count}</p>
            <p className="text-xs text-gray-500 capitalize">{b.trust_tier}</p>
            <p className="text-xs text-gray-600">avg {b.avg_trust_score.toFixed(2)}</p>
          </div>
        ))}
      </div>

      <p className="mt-3 text-xs text-gray-600">{total} active collectors</p>
    </div>
  );
}
```

- [ ] **Step 3: Add CollectorHealthSummary to home page**

In `apps/dashboard/src/app/page.tsx`, add the import:

```tsx
import { CollectorHealthSummary } from '@/features/home/CollectorHealthSummary';
```

Add after the `KpiCardRow`:

```tsx
<CollectorHealthSummary />
```

The home page return should now be:

```tsx
return (
  <div className="space-y-6 p-6">
    <h1 className="text-xl font-bold text-white">Overview</h1>

    <KpiCardRow />
    <CollectorHealthSummary />

    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ThroughputSparkline />
      <ScoreDistributionChart />
    </div>

    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <TopSuspiciousAccounts />
      <RecentAlertsFeed />
    </div>
  </div>
);
```

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/features/home/CollectorHealthSummary.tsx \
       apps/dashboard/src/features/home/hooks/useStats.ts \
       apps/dashboard/src/app/page.tsx
git commit -m "feat(dashboard): add CollectorHealthSummary component to home page"
```

---

### Task 8: Create AccountNetworkMini component

A small Sigma.js graph showing the 1-hop neighborhood of the current account on the detail page. Reuses the existing `/v1/accounts/:id/edges` data.

**Files:**

- Create: `apps/dashboard/src/features/accounts/AccountNetworkMini.tsx`
- Modify: `apps/dashboard/src/app/accounts/[id]/page.tsx`

- [ ] **Step 1: Create AccountNetworkMini component**

Create `apps/dashboard/src/features/accounts/AccountNetworkMini.tsx`:

```tsx
'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import MultiGraph from 'graphology';
import Sigma from 'sigma';
import forceAtlas2 from 'graphology-layout-forceatlas2';
import { useAccountEdges } from './hooks/useAccounts';
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP } from '@/features/network/network.constants';
import type { EdgeType } from '@/features/network/network.constants';

interface Props {
  accountId: string;
  automationScore: number;
  coordinationScore: number;
}

function nodeColor(score: number): string {
  if (score < 0.3) return '#22c55e';
  if (score <= 0.6) return '#eab308';
  return '#ef4444';
}

export function AccountNetworkMini({ accountId, automationScore, coordinationScore }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sigmaRef = useRef<Sigma | null>(null);
  const router = useRouter();
  const { data: edges, isLoading } = useAccountEdges(accountId);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !edges || edges.length === 0) return;

    const graph = new MultiGraph();

    // Add center node
    graph.addNode(accountId, {
      label: accountId.slice(0, 12),
      x: 0,
      y: 0,
      size: 10,
      color: nodeColor(automationScore),
    });

    // Add neighbor nodes and edges
    const neighbors = new Set<string>();
    for (const edge of edges) {
      const neighborId =
        edge.source_author_id === accountId ? edge.target_author_id : edge.source_author_id;

      if (!neighbors.has(neighborId)) {
        neighbors.add(neighborId);
        graph.addNode(neighborId, {
          label: neighborId.slice(0, 12),
          x: Math.random() * 100 - 50,
          y: Math.random() * 100 - 50,
          size: 5,
          color: '#6b7280',
        });
      }

      const edgeType = edge.edge_type as EdgeType;
      graph.addEdge(edge.source_author_id, edge.target_author_id, {
        color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
        size: (EDGE_THICKNESS_MAP[edgeType] ?? 2) * 0.75,
      });
    }

    if (graph.order > 1) {
      forceAtlas2.assign(graph, { iterations: 80 });
    }

    const renderer = new Sigma(graph, container, {
      renderEdgeLabels: false,
      defaultEdgeColor: '#374151',
      labelColor: { color: '#9ca3af' },
      labelSize: 9,
      labelRenderedSizeThreshold: 6,
    });

    renderer.on('clickNode', ({ node }) => {
      if (node !== accountId) {
        router.push(`/accounts/${node}`);
      }
    });

    sigmaRef.current = renderer;

    return () => {
      renderer.kill();
      sigmaRef.current = null;
    };
  }, [accountId, automationScore, edges, router]);

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-3">Network Neighborhood</h2>
        <div className="h-64 animate-pulse rounded bg-gray-800" />
      </div>
    );
  }

  if (!edges || edges.length === 0) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-3">Network Neighborhood</h2>
        <p className="text-sm text-gray-500">No edges found for this account.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
      <h2 className="text-sm font-medium text-gray-400 mb-3">Network Neighborhood</h2>
      <div
        ref={containerRef}
        className="h-64 w-full rounded"
        style={{ backgroundColor: '#030712' }}
      />
      <p className="mt-2 text-xs text-gray-600">
        {edges.length} edges to{' '}
        {new Set(edges.flatMap((e) => [e.source_author_id, e.target_author_id])).size - 1} neighbors
      </p>
    </div>
  );
}
```

- [ ] **Step 2: Add AccountNetworkMini to account detail page**

In `apps/dashboard/src/app/accounts/[id]/page.tsx`, add import:

```tsx
import dynamic from 'next/dynamic';

const AccountNetworkMini = dynamic(
  () => import('@/features/accounts/AccountNetworkMini').then((m) => m.AccountNetworkMini),
  { ssr: false }
);
```

Add the component inside the right column `<div className="space-y-6">`, after `AccountEdgeList`:

```tsx
<AccountNetworkMini
  accountId={id}
  automationScore={account.automation_score ?? 0}
  coordinationScore={account.coordination_score ?? 0}
/>
```

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/features/accounts/AccountNetworkMini.tsx \
       apps/dashboard/src/app/accounts/\[id\]/page.tsx
git commit -m "feat(dashboard): add AccountNetworkMini Sigma.js graph to account detail"
```

---

## Phase 4 — Role-Based Access Control

### Task 9: Add `public` role type and RoleGuard to API

Extend the JWT payload to include a `public` role. Create a `@Roles()` decorator and `RoleGuard` that restricts API endpoints by analyst role. Apply it to sensitive endpoints (accounts raw data, alert management).

**Files:**

- Modify: `libs/domain/auth/jwt-payload.interface.ts`
- Create: `apps/api/src/app/modules/auth/decorators/roles.decorator.ts`
- Create: `apps/api/src/app/modules/auth/guards/role.guard.ts`
- Create: `apps/api/test/unit/auth/role.guard.spec.ts`
- Modify: `apps/api/src/app/modules/accounts/accounts.controller.ts`
- Modify: `apps/api/src/app/modules/alerts/alerts.controller.ts`

- [ ] **Step 1: Write failing test for RoleGuard**

Create `apps/api/test/unit/auth/role.guard.spec.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleGuard } from '../../../src/app/modules/auth/guards/role.guard';

function createMockContext(role: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: { sub: 'u1', role, trust_score_band: 'B', jti: 'j1' } }),
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as any;
}

describe('RoleGuard', () => {
  let guard: RoleGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RoleGuard(reflector);
  });

  it('allows when no roles are set on the handler', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const ctx = createMockContext('analyst');

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows when user role is in the allowed list', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['analyst', 'staff']);
    const ctx = createMockContext('analyst');

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws ForbiddenException when user role is not allowed', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['staff']);
    const ctx = createMockContext('public');

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('allows staff access to staff-only endpoints', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['staff']);
    const ctx = createMockContext('staff');

    expect(guard.canActivate(ctx)).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/api && npx vitest run test/unit/auth/role.guard.spec.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Update AnalystRole type**

In `libs/domain/auth/jwt-payload.interface.ts`, update the type:

```typescript
export type AnalystRole = 'analyst' | 'guardian' | 'staff' | 'public';
```

- [ ] **Step 4: Create Roles decorator**

Create `apps/api/src/app/modules/auth/decorators/roles.decorator.ts`:

```typescript
import { SetMetadata } from '@nestjs/common';
import type { AnalystRole } from '../../../../../../../libs/domain/auth/jwt-payload.interface';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: AnalystRole[]) => SetMetadata(ROLES_KEY, roles);
```

- [ ] **Step 5: Create RoleGuard**

Create `apps/api/src/app/modules/auth/guards/role.guard.ts`:

```typescript
import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { AnalystRole } from '../../../../../../../libs/domain/auth/jwt-payload.interface';

@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<AnalystRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const userRole = request.user?.role as AnalystRole;

    if (!requiredRoles.includes(userRole)) {
      throw new ForbiddenException('Insufficient role privileges');
    }

    return true;
  }
}
```

- [ ] **Step 6: Run role guard tests**

```bash
cd apps/api && npx vitest run test/unit/auth/role.guard.spec.ts
```

Expected: all tests PASS.

- [ ] **Step 7: Apply RoleGuard to sensitive endpoints**

In `apps/api/src/app/modules/accounts/accounts.controller.ts`, add imports and guard to observation/edge endpoints:

```typescript
import { UseGuards } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { RoleGuard } from '../auth/guards/role.guard';
```

Add guards to endpoints that expose raw data (observations, edges):

```typescript
@Get(':id/observations')
@UseGuards(RoleGuard)
@Roles('analyst', 'guardian', 'staff')
getObservations(/* ... */) { /* ... */ }

@Get(':id/edges')
@UseGuards(RoleGuard)
@Roles('analyst', 'guardian', 'staff')
getEdges(/* ... */) { /* ... */ }
```

In `apps/api/src/app/modules/alerts/alerts.controller.ts`, guard the mutation endpoints:

```typescript
import { UseGuards } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { RoleGuard } from '../auth/guards/role.guard';
```

```typescript
@Post(':id/acknowledge')
@UseGuards(RoleGuard)
@Roles('analyst', 'guardian', 'staff')
async acknowledge(/* ... */) { /* ... */ }

@Post(':id/dismiss')
@UseGuards(RoleGuard)
@Roles('guardian', 'staff')
async dismiss(/* ... */) { /* ... */ }
```

- [ ] **Step 8: Commit**

```bash
git add libs/domain/auth/jwt-payload.interface.ts \
       apps/api/src/app/modules/auth/decorators/roles.decorator.ts \
       apps/api/src/app/modules/auth/guards/role.guard.ts \
       apps/api/test/unit/auth/ \
       apps/api/src/app/modules/accounts/accounts.controller.ts \
       apps/api/src/app/modules/alerts/alerts.controller.ts
git commit -m "feat(api): add public role type, RoleGuard, and role-based endpoint protection"
```

---

### Task 10: Add RoleGate component and route protection to dashboard

A `<RoleGate>` wrapper component that conditionally renders children based on the user's role. Apply to pages and UI elements that should be hidden from public users.

**Files:**

- Create: `apps/dashboard/src/shared/components/RoleGate.tsx`
- Modify: `apps/dashboard/src/app/accounts/[id]/page.tsx`
- Modify: `apps/dashboard/src/app/alerts/page.tsx`

- [ ] **Step 1: Create RoleGate component**

Create `apps/dashboard/src/shared/components/RoleGate.tsx`:

```tsx
'use client';

import type { ReactNode } from 'react';
import { useAuth, type UserRole } from '@/shared/hooks/useAuth.hook';

interface Props {
  allowed: UserRole[];
  children: ReactNode;
  fallback?: ReactNode;
}

export function RoleGate({ allowed, children, fallback = null }: Props) {
  const { data: user, isLoading } = useAuth();

  if (isLoading) return null;

  if (!user || !allowed.includes(user.role)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
```

- [ ] **Step 2: Update useAuth to include public role**

In `apps/dashboard/src/shared/hooks/useAuth.hook.ts`, update the type:

```typescript
export type UserRole = 'analyst' | 'guardian' | 'staff' | 'public';
```

- [ ] **Step 3: Apply RoleGate to sensitive UI sections**

In `apps/dashboard/src/app/accounts/[id]/page.tsx`, wrap observation timeline and edge list with RoleGate:

```tsx
import { RoleGate } from '@/shared/components/RoleGate';
```

Wrap the raw data sections:

```tsx
<RoleGate allowed={['analyst', 'guardian', 'staff']}>
  <AccountObservationTimeline accountId={id} />
  <AccountEdgeList accountId={id} />
  <AccountNetworkMini
    accountId={id}
    automationScore={account.automation_score ?? 0}
    coordinationScore={account.coordination_score ?? 0}
  />
</RoleGate>
```

In `apps/dashboard/src/app/alerts/page.tsx`, wrap the acknowledge/dismiss actions. Change the callbacks passed to `AlertFeed`:

```tsx
import { RoleGate } from '@/shared/components/RoleGate';
import { useAuth } from '@/shared/hooks/useAuth.hook';
```

Inside the component, after existing hooks:

```tsx
const { data: user } = useAuth();
const canManageAlerts = user && ['analyst', 'guardian', 'staff'].includes(user.role);
```

Update the `AlertFeed` props:

```tsx
<AlertFeed
  alerts={displayedAlerts}
  isLoading={isLoading}
  onAcknowledge={canManageAlerts ? (id) => acknowledge.mutate(id) : undefined}
  onDismiss={canManageAlerts ? (id) => dismiss.mutate(id) : undefined}
/>
```

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/shared/components/RoleGate.tsx \
       apps/dashboard/src/shared/hooks/useAuth.hook.ts \
       apps/dashboard/src/app/accounts/\[id\]/page.tsx \
       apps/dashboard/src/app/alerts/page.tsx
git commit -m "feat(dashboard): add RoleGate component and role-based UI protection"
```

---

## Phase 5 — Grafana Ops Dashboards

### Task 11: Create remaining Grafana dashboards

Create 4 dashboard JSON files using the same format as the existing `pipeline-overview.json`. Each dashboard uses metrics from the Prometheus exporters already configured.

**Files:**

- Create: `infra/grafana/dashboards/queue-health.json`
- Create: `infra/grafana/dashboards/worker-performance.json`
- Create: `infra/grafana/dashboards/database.json`
- Create: `infra/grafana/dashboards/redis.json`
- Modify: `infra/prometheus/prometheus.yml`

- [ ] **Step 1: Add API scrape target to Prometheus**

In `infra/prometheus/prometheus.yml`, add the API service as a scrape target for worker metrics:

```yaml
- job_name: api
  static_configs:
    - targets:
        - api:3000
  metrics_path: /metrics
```

- [ ] **Step 2: Create Queue Health dashboard**

Create `infra/grafana/dashboards/queue-health.json`:

```json
{
  "annotations": { "list": [] },
  "editable": true,
  "fiscalYearStartMonth": 0,
  "graphTooltip": 1,
  "id": null,
  "links": [],
  "panels": [
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 0 },
      "id": 100,
      "title": "Queue Depth",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "axisLabel": "messages",
            "fillOpacity": 15,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 1 },
      "id": 1,
      "options": {
        "legend": {
          "calcs": ["lastNotNull", "max"],
          "displayMode": "table",
          "placement": "bottom"
        },
        "tooltip": { "mode": "multi", "sort": "desc" }
      },
      "targets": [
        {
          "expr": "rabbitmq_queue_messages_ready{vhost=\"dissipate\"}",
          "legendFormat": "{{queue}} ready",
          "refId": "A"
        }
      ],
      "title": "Messages Ready",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "axisLabel": "messages",
            "fillOpacity": 15,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 1 },
      "id": 2,
      "options": {
        "legend": {
          "calcs": ["lastNotNull", "max"],
          "displayMode": "table",
          "placement": "bottom"
        },
        "tooltip": { "mode": "multi", "sort": "desc" }
      },
      "targets": [
        {
          "expr": "rabbitmq_queue_messages_unacked{vhost=\"dissipate\"}",
          "legendFormat": "{{queue}} unacked",
          "refId": "A"
        }
      ],
      "title": "Messages Unacknowledged",
      "type": "timeseries"
    },
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 9 },
      "id": 101,
      "title": "Throughput",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "axisLabel": "msg/s",
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "ops"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 10 },
      "id": 3,
      "options": {
        "legend": { "calcs": ["mean", "max"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "rate(rabbitmq_queue_messages_published_total{vhost=\"dissipate\"}[5m])",
          "legendFormat": "{{queue}} publish",
          "refId": "A"
        }
      ],
      "title": "Publish Rate",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "axisLabel": "msg/s",
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "ops"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 10 },
      "id": 4,
      "options": {
        "legend": { "calcs": ["mean", "max"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "rate(rabbitmq_queue_messages_delivered_total{vhost=\"dissipate\"}[5m])",
          "legendFormat": "{{queue}} deliver",
          "refId": "A"
        }
      ],
      "title": "Deliver Rate",
      "type": "timeseries"
    },
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 18 },
      "id": 102,
      "title": "Consumer Health",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 19 },
      "id": 5,
      "options": {
        "legend": { "calcs": ["lastNotNull"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "rabbitmq_queue_consumers{vhost=\"dissipate\"}",
          "legendFormat": "{{queue}}",
          "refId": "A"
        }
      ],
      "title": "Active Consumers per Queue",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "thresholds": {
            "steps": [
              { "color": "green", "value": null },
              { "color": "yellow", "value": 100 },
              { "color": "red", "value": 1000 }
            ]
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 19 },
      "id": 6,
      "options": {
        "colorMode": "value",
        "graphMode": "area",
        "justifyMode": "auto",
        "orientation": "auto",
        "reduceOptions": { "calcs": ["lastNotNull"], "fields": "", "values": false },
        "textMode": "auto"
      },
      "targets": [
        {
          "expr": "rabbitmq_queue_messages{vhost=\"dissipate\"}",
          "legendFormat": "{{queue}}",
          "refId": "A"
        }
      ],
      "title": "Queue Depth (stat)",
      "type": "stat"
    }
  ],
  "schemaVersion": 39,
  "tags": ["rabbitmq", "queues"],
  "templating": {
    "list": [
      {
        "current": { "selected": false, "text": "Prometheus", "value": "prometheus" },
        "hide": 0,
        "includeAll": false,
        "name": "DS_PROMETHEUS",
        "options": [],
        "query": "prometheus",
        "refresh": 1,
        "type": "datasource"
      }
    ]
  },
  "time": { "from": "now-6h", "to": "now" },
  "title": "Queue Health",
  "uid": "queue-health"
}
```

- [ ] **Step 3: Create Worker Performance dashboard**

Create `infra/grafana/dashboards/worker-performance.json`:

```json
{
  "annotations": { "list": [] },
  "editable": true,
  "fiscalYearStartMonth": 0,
  "graphTooltip": 1,
  "id": null,
  "links": [],
  "panels": [
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 0 },
      "id": 100,
      "title": "Worker Processing",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "axisLabel": "msg/s",
            "fillOpacity": 15,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "ops"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 1 },
      "id": 1,
      "options": {
        "legend": { "calcs": ["mean", "max"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "rate(rabbitmq_queue_messages_acked_total{vhost=\"dissipate\"}[5m])",
          "legendFormat": "{{queue}} ack rate",
          "refId": "A"
        }
      ],
      "title": "Worker Ack Rate (proxy for processing speed)",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 15,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 1 },
      "id": 2,
      "options": {
        "legend": {
          "calcs": ["lastNotNull", "max"],
          "displayMode": "table",
          "placement": "bottom"
        },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "rabbitmq_queue_messages_unacked{vhost=\"dissipate\"}",
          "legendFormat": "{{queue}} in-flight",
          "refId": "A"
        }
      ],
      "title": "In-Flight Messages (worker backlog)",
      "type": "timeseries"
    },
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 9 },
      "id": 101,
      "title": "Queue Latency Proxy",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 24, "x": 0, "y": 10 },
      "id": 3,
      "options": {
        "legend": { "calcs": ["mean", "max"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "rabbitmq_queue_messages_ready{vhost=\"dissipate\"} / (rate(rabbitmq_queue_messages_delivered_total{vhost=\"dissipate\"}[5m]) > 0)",
          "legendFormat": "{{queue}} est. wait (msgs/rate)",
          "refId": "A"
        }
      ],
      "title": "Estimated Queue Wait (messages / deliver rate)",
      "type": "timeseries"
    }
  ],
  "schemaVersion": 39,
  "tags": ["workers", "performance"],
  "templating": {
    "list": [
      {
        "current": { "selected": false, "text": "Prometheus", "value": "prometheus" },
        "hide": 0,
        "includeAll": false,
        "name": "DS_PROMETHEUS",
        "options": [],
        "query": "prometheus",
        "refresh": 1,
        "type": "datasource"
      }
    ]
  },
  "time": { "from": "now-6h", "to": "now" },
  "title": "Worker Performance",
  "uid": "worker-performance"
}
```

- [ ] **Step 4: Create Database dashboard**

Create `infra/grafana/dashboards/database.json`:

```json
{
  "annotations": { "list": [] },
  "editable": true,
  "fiscalYearStartMonth": 0,
  "graphTooltip": 1,
  "id": null,
  "links": [],
  "panels": [
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 0 },
      "id": 100,
      "title": "Connections",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 15,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 1 },
      "id": 1,
      "options": {
        "legend": {
          "calcs": ["lastNotNull", "max"],
          "displayMode": "table",
          "placement": "bottom"
        },
        "tooltip": { "mode": "multi" }
      },
      "targets": [{ "expr": "pg_stat_activity_count", "legendFormat": "{{state}}", "refId": "A" }],
      "title": "Active Connections by State",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "thresholds": {
            "steps": [
              { "color": "green", "value": null },
              { "color": "yellow", "value": 50 },
              { "color": "red", "value": 90 }
            ]
          },
          "unit": "percent",
          "max": 100
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 1 },
      "id": 2,
      "options": {
        "colorMode": "value",
        "graphMode": "area",
        "orientation": "auto",
        "reduceOptions": { "calcs": ["lastNotNull"] },
        "textMode": "auto"
      },
      "targets": [
        {
          "expr": "pg_stat_activity_count / pg_settings_max_connections * 100",
          "legendFormat": "connection utilization",
          "refId": "A"
        }
      ],
      "title": "Connection Pool Utilization %",
      "type": "stat"
    },
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 9 },
      "id": 101,
      "title": "Database Size & Tables",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "decbytes"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 10 },
      "id": 3,
      "options": {
        "legend": { "calcs": ["lastNotNull"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "pg_database_size_bytes{datname=\"dissipate\"}",
          "legendFormat": "dissipate DB size",
          "refId": "A"
        }
      ],
      "title": "Database Size",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 10 },
      "id": 4,
      "options": {
        "legend": {
          "calcs": ["lastNotNull"],
          "displayMode": "table",
          "placement": "bottom",
          "sortBy": "Last *",
          "sortDesc": true
        },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "pg_stat_user_tables_n_live_tup{datname=\"dissipate\"}",
          "legendFormat": "{{relname}}",
          "refId": "A"
        }
      ],
      "title": "Row Count per Table",
      "type": "timeseries"
    },
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 18 },
      "id": 102,
      "title": "Query Performance",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "ops"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 19 },
      "id": 5,
      "options": {
        "legend": { "calcs": ["mean", "max"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "rate(pg_stat_user_tables_seq_scan{datname=\"dissipate\"}[5m])",
          "legendFormat": "{{relname}} seq scan/s",
          "refId": "A"
        },
        {
          "expr": "rate(pg_stat_user_tables_idx_scan{datname=\"dissipate\"}[5m])",
          "legendFormat": "{{relname}} idx scan/s",
          "refId": "B"
        }
      ],
      "title": "Scan Rates (seq vs index)",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "ops"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 19 },
      "id": 6,
      "options": {
        "legend": { "calcs": ["mean"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "rate(pg_stat_user_tables_n_tup_ins{datname=\"dissipate\"}[5m])",
          "legendFormat": "{{relname}} inserts/s",
          "refId": "A"
        },
        {
          "expr": "rate(pg_stat_user_tables_n_tup_upd{datname=\"dissipate\"}[5m])",
          "legendFormat": "{{relname}} updates/s",
          "refId": "B"
        },
        {
          "expr": "rate(pg_stat_user_tables_n_tup_del{datname=\"dissipate\"}[5m])",
          "legendFormat": "{{relname}} deletes/s",
          "refId": "C"
        }
      ],
      "title": "DML Rate (ins/upd/del)",
      "type": "timeseries"
    }
  ],
  "schemaVersion": 39,
  "tags": ["postgres", "database"],
  "templating": {
    "list": [
      {
        "current": { "selected": false, "text": "Prometheus", "value": "prometheus" },
        "hide": 0,
        "includeAll": false,
        "name": "DS_PROMETHEUS",
        "options": [],
        "query": "prometheus",
        "refresh": 1,
        "type": "datasource"
      }
    ]
  },
  "time": { "from": "now-6h", "to": "now" },
  "title": "Database",
  "uid": "database"
}
```

- [ ] **Step 5: Create Redis dashboard**

Create `infra/grafana/dashboards/redis.json`:

```json
{
  "annotations": { "list": [] },
  "editable": true,
  "fiscalYearStartMonth": 0,
  "graphTooltip": 1,
  "id": null,
  "links": [],
  "panels": [
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 0 },
      "id": 100,
      "title": "Memory",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 15,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "decbytes"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 1 },
      "id": 1,
      "options": {
        "legend": {
          "calcs": ["lastNotNull", "max"],
          "displayMode": "table",
          "placement": "bottom"
        },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        { "expr": "redis_memory_used_bytes", "legendFormat": "used", "refId": "A" },
        { "expr": "redis_memory_max_bytes", "legendFormat": "max", "refId": "B" }
      ],
      "title": "Memory Usage",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "thresholds": {
            "steps": [
              { "color": "green", "value": null },
              { "color": "yellow", "value": 70 },
              { "color": "red", "value": 90 }
            ]
          },
          "unit": "percent",
          "max": 100
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 1 },
      "id": 2,
      "options": {
        "colorMode": "value",
        "graphMode": "area",
        "orientation": "auto",
        "reduceOptions": { "calcs": ["lastNotNull"] },
        "textMode": "auto"
      },
      "targets": [
        {
          "expr": "redis_memory_used_bytes / redis_memory_max_bytes * 100",
          "legendFormat": "memory utilization",
          "refId": "A"
        }
      ],
      "title": "Memory Utilization %",
      "type": "stat"
    },
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 9 },
      "id": 101,
      "title": "Commands & Clients",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "ops"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 10 },
      "id": 3,
      "options": {
        "legend": { "calcs": ["mean", "max"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        {
          "expr": "rate(redis_commands_processed_total[5m])",
          "legendFormat": "commands/s",
          "refId": "A"
        }
      ],
      "title": "Command Rate",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 10 },
      "id": 4,
      "options": {
        "legend": { "calcs": ["lastNotNull"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        { "expr": "redis_connected_clients", "legendFormat": "connected clients", "refId": "A" },
        { "expr": "redis_blocked_clients", "legendFormat": "blocked clients", "refId": "B" }
      ],
      "title": "Connected / Blocked Clients",
      "type": "timeseries"
    },
    {
      "collapsed": false,
      "gridPos": { "h": 1, "w": 24, "x": 0, "y": 18 },
      "id": 102,
      "title": "Cache Performance",
      "type": "row"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "ops"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 0, "y": 19 },
      "id": 5,
      "options": {
        "legend": { "calcs": ["mean"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [
        { "expr": "rate(redis_keyspace_hits_total[5m])", "legendFormat": "hits/s", "refId": "A" },
        {
          "expr": "rate(redis_keyspace_misses_total[5m])",
          "legendFormat": "misses/s",
          "refId": "B"
        }
      ],
      "title": "Hit / Miss Rate",
      "type": "timeseries"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "thresholds": {
            "steps": [
              { "color": "red", "value": null },
              { "color": "yellow", "value": 80 },
              { "color": "green", "value": 95 }
            ]
          },
          "unit": "percent",
          "max": 100
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 12, "x": 12, "y": 19 },
      "id": 6,
      "options": {
        "colorMode": "value",
        "graphMode": "area",
        "orientation": "auto",
        "reduceOptions": { "calcs": ["lastNotNull"] },
        "textMode": "auto"
      },
      "targets": [
        {
          "expr": "redis_keyspace_hits_total / (redis_keyspace_hits_total + redis_keyspace_misses_total) * 100",
          "legendFormat": "hit rate %",
          "refId": "A"
        }
      ],
      "title": "Cache Hit Rate %",
      "type": "stat"
    },
    {
      "datasource": { "type": "prometheus", "uid": "${DS_PROMETHEUS}" },
      "fieldConfig": {
        "defaults": {
          "color": { "mode": "palette-classic" },
          "custom": {
            "axisBorderShow": false,
            "fillOpacity": 10,
            "lineWidth": 2,
            "showPoints": "never"
          },
          "unit": "short"
        },
        "overrides": []
      },
      "gridPos": { "h": 8, "w": 24, "x": 0, "y": 27 },
      "id": 7,
      "options": {
        "legend": { "calcs": ["lastNotNull"], "displayMode": "table", "placement": "bottom" },
        "tooltip": { "mode": "multi" }
      },
      "targets": [{ "expr": "redis_db_keys", "legendFormat": "{{db}} keys", "refId": "A" }],
      "title": "Keys per Database",
      "type": "timeseries"
    }
  ],
  "schemaVersion": 39,
  "tags": ["redis", "cache"],
  "templating": {
    "list": [
      {
        "current": { "selected": false, "text": "Prometheus", "value": "prometheus" },
        "hide": 0,
        "includeAll": false,
        "name": "DS_PROMETHEUS",
        "options": [],
        "query": "prometheus",
        "refresh": 1,
        "type": "datasource"
      }
    ]
  },
  "time": { "from": "now-6h", "to": "now" },
  "title": "Redis",
  "uid": "redis"
}
```

- [ ] **Step 6: Commit**

```bash
git add infra/grafana/dashboards/queue-health.json \
       infra/grafana/dashboards/worker-performance.json \
       infra/grafana/dashboards/database.json \
       infra/grafana/dashboards/redis.json \
       infra/prometheus/prometheus.yml
git commit -m "feat(ops): add Queue Health, Worker Performance, Database, Redis Grafana dashboards"
```
