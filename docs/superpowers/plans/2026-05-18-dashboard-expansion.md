# Dashboard Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand the dashboard to match the analyst dashboard spec — add navigation, fix campaign detail data flow (empty timeline/graph), render missing campaign summary fields, and add DSAR indicators.

**Architecture:** Add a persistent sidebar navigation to the layout for page discovery. Create two new API endpoints (`/v1/campaigns/:id/timeline` and `/v1/campaigns/:id/graph`) to populate the empty campaign detail panels. Extend the summary panel and detail view with fields already present in the DTO but not rendered.

**Tech Stack:** NestJS 10, Drizzle ORM, Next.js 14, TanStack Query 5, Recharts, Sigma 3, Vitest

---

## File Structure

### API — Create

- `apps/api/src/app/modules/dashboard/campaign/campaign-timeline.repository.ts` — hourly observation aggregation query
- `apps/api/src/app/modules/dashboard/campaign/campaign-graph.repository.ts` — campaign graph nodes/edges query
- `apps/api/test/unit/dashboard/campaign-timeline.repository.spec.ts`
- `apps/api/test/unit/dashboard/campaign-graph.repository.spec.ts`

### API — Modify

- `apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts` — add timeline + graph endpoints
- `apps/api/src/app/modules/dashboard/campaign/campaign.service.ts` — add timeline + graph methods (or inject repos directly in controller)

### Dashboard — Create

- `apps/dashboard/src/shared/components/Sidebar.tsx` — persistent nav sidebar with page links
- `apps/dashboard/src/features/campaigns/CampaignDetailHeader.tsx` — DSAR badge + back nav for detail view

### Dashboard — Modify

- `apps/dashboard/src/app/layout.tsx` — add Sidebar to layout
- `apps/dashboard/src/features/campaigns/CampaignDetailView.tsx` — fetch timeline + graph data, pass to panels
- `apps/dashboard/src/features/campaigns/CampaignDetailView.hook.ts` — add timeline + graph queries
- `apps/dashboard/src/features/campaigns/CampaignSummaryPanel.tsx` — render narratives, hashtags, target entities, observation count
- `apps/dashboard/src/features/campaigns/CampaignTimelinePanel.tsx` — format timestamp labels

---

## Task 1: Add navigation sidebar to layout

**Files:**

- Create: `apps/dashboard/src/shared/components/Sidebar.tsx`
- Modify: `apps/dashboard/src/app/layout.tsx`

- [ ] **Step 1: Create Sidebar component**

Create `apps/dashboard/src/shared/components/Sidebar.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  {
    href: '/',
    label: 'Overview',
    icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1',
  },
  {
    href: '/campaigns',
    label: 'Campaigns',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2',
  },
  {
    href: '/accounts',
    label: 'Accounts',
    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  },
  {
    href: '/alerts',
    label: 'Alerts',
    icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  },
  {
    href: '/network',
    label: 'Network',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
  },
] as const;

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex w-48 shrink-0 flex-col border-r border-gray-800 bg-gray-950 py-4">
      {NAV_ITEMS.map(({ href, label, icon }) => {
        const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
              active
                ? 'bg-gray-800/60 text-white font-medium border-r-2 border-blue-500'
                : 'text-gray-400 hover:text-white hover:bg-gray-900'
            }`}
          >
            <svg
              className="h-4 w-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
            </svg>
            {label}
          </Link>
        );
      })}
    </aside>
  );
}
```

- [ ] **Step 2: Update layout to include Sidebar**

Replace the `<main>` section in `apps/dashboard/src/app/layout.tsx`. The nav bar stays, but below it add a flex row with sidebar + main content:

```tsx
import { Sidebar } from '@/shared/components/Sidebar';
```

Change the body content from:

```tsx
<nav className="flex items-center justify-between border-b border-gray-800 px-6 py-3">
  <span className="text-sm font-semibold text-gray-300">Dissipate</span>
  <ConnectionStatusIndicator />
</nav>
<main>{children}</main>
```

To:

```tsx
<nav className="flex items-center justify-between border-b border-gray-800 px-6 py-3">
  <span className="text-sm font-semibold text-gray-300">Dissipate</span>
  <ConnectionStatusIndicator />
</nav>
<div className="flex flex-1 overflow-hidden">
  <Sidebar />
  <main className="flex-1 overflow-y-auto">{children}</main>
</div>
```

Also update the `<body>` className to include `flex flex-col`:

```tsx
<body className="bg-gray-950 text-gray-100 h-screen flex flex-col">
```

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/shared/components/Sidebar.tsx apps/dashboard/src/app/layout.tsx
git commit -m "feat(dashboard): add persistent sidebar navigation"
```

---

## Task 2: Add campaign timeline API endpoint

Returns hourly observation counts and average coordination scores for a campaign. Used by `CampaignTimelinePanel`.

**Files:**

- Create: `apps/api/src/app/modules/dashboard/campaign/campaign-timeline.repository.ts`
- Modify: `apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts`

- [ ] **Step 1: Create timeline repository**

Create `apps/api/src/app/modules/dashboard/campaign/campaign-timeline.repository.ts`:

```typescript
import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';

export interface TimelinePoint {
  timestamp: string;
  observation_count: number;
  coordination_score: number;
}

@Injectable()
export class CampaignTimelineRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async getTimeline(campaignId: string): Promise<TimelinePoint[]> {
    const result = await this.db.execute(sql`
      SELECT
        to_char(date_trunc('hour', o.observed_at), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS timestamp,
        count(*)::int AS observation_count,
        coalesce(avg(a.coordination_score), 0)::real AS coordination_score
      FROM campaign_observations co
      JOIN observations o ON o.observation_id = co.observation_id
      LEFT JOIN accounts a ON a.platform_author_id = o.platform_author_id
      WHERE co.campaign_id = ${campaignId}::uuid
      GROUP BY 1
      ORDER BY 1
    `);
    return result.rows as TimelinePoint[];
  }
}
```

- [ ] **Step 2: Add endpoint to campaign controller**

In `apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts`, import and inject the repository, then add the endpoint:

```typescript
import { CampaignTimelineRepository } from './campaign-timeline.repository';
```

Add to constructor:

```typescript
constructor(
  private readonly campaignService: CampaignService,
  private readonly permalinkService: PermalinkService,
  private readonly timelineRepo: CampaignTimelineRepository,
) {}
```

Add endpoint:

```typescript
@Get(':id/timeline')
getTimeline(@Param('id') id: string) {
  return this.timelineRepo.getTimeline(id);
}
```

- [ ] **Step 3: Register in module**

Add `CampaignTimelineRepository` to the providers array in the campaign module file.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/dashboard/campaign/
git commit -m "feat(api): add campaign timeline endpoint with hourly observation aggregation"
```

---

## Task 3: Add campaign graph API endpoint

Returns nodes (accounts) and edges involved in a campaign's coordination network.

**Files:**

- Create: `apps/api/src/app/modules/dashboard/campaign/campaign-graph.repository.ts`
- Modify: `apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts`

- [ ] **Step 1: Create graph repository**

Create `apps/api/src/app/modules/dashboard/campaign/campaign-graph.repository.ts`:

```typescript
import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../../infrastructure/database/tokens';

export interface GraphNode {
  id: string;
  pseudonym: string;
  coordination_score: number;
  automation_score: number;
  platform: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  weight: number;
}

export interface CampaignGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

@Injectable()
export class CampaignGraphRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async getGraph(campaignId: string): Promise<CampaignGraph> {
    // Get all accounts linked to this campaign's observations
    const nodesResult = await this.db.execute(sql`
      SELECT DISTINCT
        a.platform_author_id AS id,
        left(encode(sha256(a.platform_author_id::bytea), 'hex'), 16) AS pseudonym,
        coalesce(a.coordination_score, 0)::real AS coordination_score,
        coalesce(a.automation_score, 0)::real AS automation_score,
        a.platform
      FROM campaign_observations co
      JOIN observations o ON o.observation_id = co.observation_id
      JOIN accounts a ON a.platform_author_id = o.platform_author_id
      WHERE co.campaign_id = ${campaignId}::uuid
      LIMIT 200
    `);

    if (nodesResult.rows.length === 0) {
      return { nodes: [], edges: [] };
    }

    const authorIds = nodesResult.rows.map((r: any) => r.id);

    // Get edges between these accounts
    const edgesResult = await this.db.execute(sql`
      SELECT
        e.edge_id::text AS id,
        e.source_author_id AS source,
        e.target_author_id AS target,
        e.edge_type AS type,
        e.weight::real AS weight
      FROM edges e
      WHERE e.source_author_id = ANY(${authorIds})
        AND e.target_author_id = ANY(${authorIds})
      ORDER BY e.weight DESC
      LIMIT 500
    `);

    return {
      nodes: nodesResult.rows as GraphNode[],
      edges: edgesResult.rows as GraphEdge[],
    };
  }
}
```

- [ ] **Step 2: Add endpoint to campaign controller**

In `apps/api/src/app/modules/dashboard/campaign/campaign.controller.ts`:

```typescript
import { CampaignGraphRepository } from './campaign-graph.repository';
```

Add to constructor:

```typescript
constructor(
  private readonly campaignService: CampaignService,
  private readonly permalinkService: PermalinkService,
  private readonly timelineRepo: CampaignTimelineRepository,
  private readonly graphRepo: CampaignGraphRepository,
) {}
```

Add endpoint:

```typescript
@Get(':id/graph')
getGraph(@Param('id') id: string) {
  return this.graphRepo.getGraph(id);
}
```

- [ ] **Step 3: Register in module**

Add `CampaignGraphRepository` to the providers array.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/app/modules/dashboard/campaign/
git commit -m "feat(api): add campaign graph endpoint with coordination network nodes and edges"
```

---

## Task 4: Wire campaign detail to fetch timeline + graph data

The campaign detail view currently passes `data=[]` to the timeline and `dto={{ nodes: [], edges: [] }}` to the network graph. Fix this by adding queries in the hook and passing the results to the panels.

**Files:**

- Modify: `apps/dashboard/src/features/campaigns/CampaignDetailView.hook.ts`
- Modify: `apps/dashboard/src/features/campaigns/CampaignDetailView.tsx`

- [ ] **Step 1: Add timeline and graph queries to hook**

In `apps/dashboard/src/features/campaigns/CampaignDetailView.hook.ts`, add two new queries:

```typescript
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiClient } from '@/shared/api/api.client';
import type { CampaignDto } from './campaign.types';

interface TimelinePoint {
  timestamp: string;
  observation_count: number;
  coordination_score: number;
}

interface GraphNode {
  id: string;
  pseudonym: string;
  coordination_score: number;
  automation_score: number;
  platform: string;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  weight: number;
}

interface CampaignGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export function useCampaignDetail(id: string) {
  const queryClient = useQueryClient();
  const [timeWindowFilter, setTimeWindowFilter] = useState<{ from: string; to: string } | null>(
    null
  );

  const query = useQuery<CampaignDto>({
    queryKey: ['campaign', id],
    queryFn: () => apiClient<CampaignDto>(`/v1/campaigns/${id}`),
    staleTime: 30_000,
    enabled: Boolean(id),
  });

  const timeline = useQuery<TimelinePoint[]>({
    queryKey: ['campaign', id, 'timeline'],
    queryFn: () => apiClient<TimelinePoint[]>(`/v1/campaigns/${id}/timeline`),
    staleTime: 60_000,
    enabled: Boolean(id),
  });

  const graph = useQuery<CampaignGraph>({
    queryKey: ['campaign', id, 'graph'],
    queryFn: () => apiClient<CampaignGraph>(`/v1/campaigns/${id}/graph`),
    staleTime: 60_000,
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (query.data?.status === 'detected') {
      apiClient(`/v1/campaigns/${id}/open`, { method: 'POST' })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ['campaign', id] });
        })
        .catch(() => {
          /* ignore open failures */
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data?.status, id]);

  return {
    ...query,
    campaign: query.data ?? null,
    timelineData: timeline.data ?? [],
    graphData: graph.data ?? { nodes: [], edges: [] },
    timeWindowFilter,
    setTimeWindowFilter,
  };
}
```

- [ ] **Step 2: Update CampaignDetailView to use fetched data**

In `apps/dashboard/src/features/campaigns/CampaignDetailView.tsx`, update the destructuring and pass real data:

Change:

```typescript
const { campaign, isLoading, isError } = useCampaignDetail(id);
```

To:

```typescript
const { campaign, isLoading, isError, timelineData, graphData } = useCampaignDetail(id);
```

Change:

```tsx
<CampaignTimelinePanel
  data={[]}
  peakActivity={campaign.peak_activity}
  firstObserved={campaign.first_observed_at}
  lastObserved={campaign.last_observed_at}
/>
```

To:

```tsx
<CampaignTimelinePanel
  data={timelineData}
  peakActivity={campaign.peak_activity}
  firstObserved={campaign.first_observed_at}
  lastObserved={campaign.last_observed_at}
/>
```

Change:

```tsx
<CoordinationNetworkGraph dto={{ nodes: [], edges: [] }} onNodeSelect={setSelectedNode} />
```

To:

```tsx
<CoordinationNetworkGraph dto={graphData} onNodeSelect={setSelectedNode} />
```

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/features/campaigns/CampaignDetailView.hook.ts \
       apps/dashboard/src/features/campaigns/CampaignDetailView.tsx
git commit -m "feat(dashboard): wire campaign timeline and graph data to detail panels"
```

---

## Task 5: Render missing fields in CampaignSummaryPanel

The campaign DTO already includes `primary_narratives`, `hashtags`, `target_entities`, and `observation_count` but these are not rendered.

**Files:**

- Modify: `apps/dashboard/src/features/campaigns/CampaignSummaryPanel.tsx`

- [ ] **Step 1: Add narratives, hashtags, target entities, observation count**

In `apps/dashboard/src/features/campaigns/CampaignSummaryPanel.tsx`, after the existing `<dl>` block, add:

```tsx
<dt className="text-gray-400">Observations</dt>
<dd className="text-white">{campaign.observation_count.toLocaleString()}</dd>
```

After the `</dl>` tag, before the permalink link, add:

```tsx
{
  campaign.primary_narratives.length > 0 && (
    <div>
      <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Narratives</p>
      <div className="flex flex-wrap gap-1">
        {campaign.primary_narratives.map((n, i) => (
          <span key={i} className="rounded bg-gray-800 px-2 py-0.5 text-xs text-gray-300">
            {n}
          </span>
        ))}
      </div>
    </div>
  );
}

{
  campaign.hashtags.length > 0 && (
    <div>
      <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Hashtags</p>
      <div className="flex flex-wrap gap-1">
        {campaign.hashtags.map((h, i) => (
          <span key={i} className="rounded bg-blue-900/40 px-2 py-0.5 text-xs text-blue-300">
            #{h}
          </span>
        ))}
      </div>
    </div>
  );
}

{
  campaign.target_entities.length > 0 && (
    <div>
      <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Target entities</p>
      <div className="flex flex-wrap gap-1">
        {campaign.target_entities.map((e, i) => (
          <span key={i} className="rounded bg-red-900/30 px-2 py-0.5 text-xs text-red-300">
            {e}
          </span>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/campaigns/CampaignSummaryPanel.tsx
git commit -m "feat(dashboard): render narratives, hashtags, target entities in campaign summary"
```

---

## Task 6: Add DSAR flag and back nav to campaign detail

Add a header bar to the campaign detail view showing the campaign name, DSAR badge (if flagged), and back navigation.

**Files:**

- Modify: `apps/dashboard/src/features/campaigns/CampaignDetailView.tsx`

- [ ] **Step 1: Add DSAR badge and back button to detail view**

In `apps/dashboard/src/features/campaigns/CampaignDetailView.tsx`, add `useRouter` import and a header block before the grid:

```tsx
import { useParams, useRouter } from 'next/navigation';
```

After the loading/error guards, before the `return (` with the grid, add a header:

```tsx
return (
  <div className="space-y-4 p-6">
    <div className="flex items-center gap-3">
      <button
        onClick={() => router.push('/campaigns')}
        className="text-sm text-gray-400 hover:text-white"
      >
        &larr; Campaigns
      </button>
      <h1 className="text-lg font-bold text-white">{campaign.name}</h1>
      {campaign.dsar_flagged && (
        <span className="inline-flex items-center rounded-full bg-yellow-900 px-2.5 py-0.5 text-xs font-semibold text-yellow-300">
          DSAR
        </span>
      )}
    </div>

    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{/* existing panels */}</div>
  </div>
);
```

This replaces the current bare `<div className="grid ...">` return.

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/campaigns/CampaignDetailView.tsx
git commit -m "feat(dashboard): add DSAR badge and back navigation to campaign detail"
```

---

## Task 7: Format timeline timestamps

The `CampaignTimelinePanel` receives ISO timestamps like `2026-05-18T14:00:00Z`. Format them to short labels like `May 18 14:00`.

**Files:**

- Modify: `apps/dashboard/src/features/campaigns/CampaignTimelinePanel.tsx`

- [ ] **Step 1: Add timestamp formatter to XAxis**

In `apps/dashboard/src/features/campaigns/CampaignTimelinePanel.tsx`, add a tick formatter:

```tsx
function formatTick(ts: string): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${d.getHours()}:00`;
}
```

Update the `<XAxis>`:

```tsx
<XAxis dataKey="timestamp" tick={{ fontSize: 10, fill: '#9ca3af' }} tickFormatter={formatTick} />
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/campaigns/CampaignTimelinePanel.tsx
git commit -m "feat(dashboard): format campaign timeline timestamps to readable labels"
```
