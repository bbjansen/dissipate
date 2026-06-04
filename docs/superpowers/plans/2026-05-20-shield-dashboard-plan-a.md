# Shield Dashboard — Plan A: Bridge + Infrastructure + Core Panels

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Shield active dashboard with real extension data — RPC bridge protocol, workspace infrastructure, and 3 core panels (Status, Health, Insights).

**Architecture:** Upgrade the extension's dashboard-bridge.ts to a generic RPC router. Add RPC handlers in the service worker that query wa-sqlite. Create a `useShieldRpc` React Query hook on the dashboard side. Wire up a dockview workspace with 12 panel definitions, 3 presets, and implement the 3 most important panels first.

**Tech Stack:** Extension (Chrome MV3, wa-sqlite, chrome.runtime messaging), Dashboard (Next.js 14, React Query, Zustand, Dockview, Tailwind CSS).

**Spec:** `docs/superpowers/specs/2026-05-20-shield-dashboard-design.md`

**Depends on:** Plan B builds on this. All 9 remaining panels use the infrastructure created here.

---

## File Map

### New files (Dashboard)

| File                                                                | Purpose                                     |
| ------------------------------------------------------------------- | ------------------------------------------- |
| `apps/dashboard/src/features/shield/shield.workspace.ts`            | Panel definitions, presets, guestPanels     |
| `apps/dashboard/src/features/shield/shield.page.tsx`                | Page component with socket/detection wiring |
| `apps/dashboard/src/features/shield/hooks/useShieldRpc.ts`          | React Query hook wrapping postMessage RPC   |
| `apps/dashboard/src/features/shield/panels/index.ts`                | Panel component registry                    |
| `apps/dashboard/src/features/shield/panels/ShieldStatusPanel.tsx`   | Active/inactive, version, tier, obs count   |
| `apps/dashboard/src/features/shield/panels/FeedHealthPanel.tsx`     | Health score gauge with trend               |
| `apps/dashboard/src/features/shield/panels/ShieldInsightsPanel.tsx` | "Saved you from N threats" hero stats       |

### Modified files

| File                                                | Change                                         |
| --------------------------------------------------- | ---------------------------------------------- |
| `extension/src/content-scripts/dashboard-bridge.ts` | Replace with generic RPC router                |
| `extension/src/background/service-worker.ts`        | Add RPC dispatch + handlers                    |
| `apps/dashboard/src/app/shield/page.tsx`            | Import ShieldPageInner when extension detected |

---

## Task 1: RPC Bridge Protocol

**Files:**

- Modify: `extension/src/content-scripts/dashboard-bridge.ts`

- [ ] **Step 1: Replace dashboard-bridge.ts with generic RPC router**

Replace the entire file with:

```typescript
/// <reference types="chrome"/>

// Generic RPC bridge: forwards dissipate:rpc messages from the dashboard
// to the extension service worker and relays responses back.

// Also handles legacy dissipate:ping for backward compat.

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  if (!event.data || typeof event.data.type !== 'string') return;

  // Legacy ping — respond immediately
  if (event.data.type === 'dissipate:ping') {
    window.postMessage(
      {
        type: 'dissipate:pong',
        version: '0.2.0',
        capabilities: ['rpc', 'observations', 'stats', 'settings'],
      },
      '*'
    );
    return;
  }

  // RPC call
  if (event.data.type === 'dissipate:rpc') {
    const { method, params, callId } = event.data;

    chrome.runtime.sendMessage({ type: 'RPC', payload: { method, params } }, (response) => {
      window.postMessage(
        {
          type: 'dissipate:rpc-response',
          callId,
          method,
          data: response?.data ?? null,
          error: response?.error ?? chrome.runtime.lastError?.message ?? null,
        },
        '*'
      );
    });
    return; // keep channel open handled by chrome.runtime internals
  }
});
```

- [ ] **Step 2: Rebuild extension**

```bash
cd extension && npm run build
```

- [ ] **Step 3: Commit**

```bash
git add extension/src/content-scripts/dashboard-bridge.ts
git commit -m "feat(extension): upgrade dashboard bridge to generic RPC router"
```

---

## Task 2: Service Worker RPC Handlers

**Files:**

- Modify: `extension/src/background/service-worker.ts`

- [ ] **Step 1: Add RPC dispatch function**

Add this function before the `chrome.runtime.onMessage.addListener` block in the service worker:

```typescript
async function handleRpc(
  method: string,
  params: Record<string, unknown> = {}
): Promise<{ data: unknown; error?: string }> {
  try {
    const { obsRepo, accountRepo } = await getRepos();

    switch (method) {
      case 'ping': {
        const cfg = new ConfigManager();
        const tier = await cfg.getTier();
        return {
          data: {
            version: '0.2.0',
            tier,
            capabilities: ['rpc', 'observations', 'stats', 'settings'],
          },
        };
      }

      case 'getStats': {
        const cfg = new ConfigManager();
        const tier = await cfg.getTier();
        const total = await obsRepo.count();
        const today = await obsRepo.countSince(
          new Date(new Date().setHours(0, 0, 0, 0)).toISOString()
        );
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const week = await obsRepo.countSince(weekAgo);
        const platforms = await obsRepo.countByPlatform();
        const alerts = await obsRepo.countCoActionAlerts();
        const collectorHash = await cfg.getCollectorHash();
        const apiBaseUrl = await cfg.getApiBaseUrl();
        return {
          data: {
            total,
            today,
            week,
            platforms,
            alerts,
            tier,
            version: '0.2.0',
            collectorHash,
            apiBaseUrl,
          },
        };
      }

      case 'getObservations': {
        const limit = (params.limit as number) ?? 50;
        const offset = (params.offset as number) ?? 0;
        const items = await obsRepo.findRecent(limit, offset);
        const total = await obsRepo.count();
        return { data: { items, total } };
      }

      case 'getAccounts': {
        const limit = (params.limit as number) ?? 20;
        const items = await accountRepo.findTopByObsCount(limit);
        const total = await accountRepo.count();
        return { data: { items, total } };
      }

      case 'getCoActionAlerts': {
        const alerts = await obsRepo.findCoActionAlerts();
        return { data: { items: alerts } };
      }

      case 'getNarratives': {
        const items = await obsRepo.aggregateHashtags(20);
        return { data: { items } };
      }

      case 'getSourceBreakdown': {
        const items = await obsRepo.countBySource();
        return { data: { items } };
      }

      case 'getSettings': {
        const cfg = new ConfigManager();
        const tier = await cfg.getTier();
        const filters = (await cfg.get('dissipate_filter_rules')) ?? [];
        const notifications = (await cfg.get('dissipate_notification_settings')) ?? {};
        return { data: { tier, filters, notifications } };
      }

      case 'updateSettings': {
        const cfg = new ConfigManager();
        if (params.filters !== undefined) {
          await cfg.set('dissipate_filter_rules', params.filters);
        }
        if (params.notifications !== undefined) {
          await cfg.set('dissipate_notification_settings', params.notifications);
        }
        return { data: { ok: true } };
      }

      default:
        return { data: null, error: `Unknown RPC method: ${method}` };
    }
  } catch (err) {
    return { data: null, error: String(err) };
  }
}
```

- [ ] **Step 2: Add RPC case to the message router**

In the existing `routeMessage` function's switch statement, add before the `default` case:

```typescript
    case 'RPC': {
      const { method, params } = (message as any).payload;
      return handleRpc(method, params);
    }
```

- [ ] **Step 3: Add missing repository methods**

The RPC handlers call methods that may not exist yet on the repos. Add these to `LocalObservationRepo` if missing:

```typescript
async countSince(sinceIso: string): Promise<number> {
  const rows = await this.store.all(
    `SELECT COUNT(*) as c FROM observations WHERE observed_at >= ?`,
    [sinceIso],
  );
  return rows[0]?.c ?? 0;
}

async countByPlatform(): Promise<{ platform: string; count: number }[]> {
  return this.store.all(
    `SELECT platform, COUNT(*) as count FROM observations GROUP BY platform ORDER BY count DESC`,
  );
}

async countBySource(): Promise<{ source: string; count: number }[]> {
  return this.store.all(
    `SELECT source_app as source, COUNT(*) as count FROM observations WHERE source_app IS NOT NULL GROUP BY source_app ORDER BY count DESC`,
  );
}

async findRecent(limit: number, offset: number): Promise<any[]> {
  return this.store.all(
    `SELECT * FROM observations ORDER BY observed_at DESC LIMIT ? OFFSET ?`,
    [limit, offset],
  );
}

async findCoActionAlerts(): Promise<any[]> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  return this.store.all(
    `SELECT text_hash, COUNT(DISTINCT author_id_hash) as author_count, MAX(observed_at) as latest
     FROM observations
     WHERE observed_at >= ?
     GROUP BY text_hash
     HAVING COUNT(DISTINCT author_id_hash) >= 3
     ORDER BY latest DESC
     LIMIT 20`,
    [since],
  );
}

async aggregateHashtags(limit: number): Promise<{ category: string; count: number }[]> {
  // hashtags_json is a JSON array stored as text
  const rows = await this.store.all(
    `SELECT hashtags_json FROM observations WHERE hashtags_json IS NOT NULL AND hashtags_json != '[]'`,
  );
  const counts: Record<string, number> = {};
  for (const row of rows) {
    try {
      const tags = JSON.parse(row.hashtags_json);
      for (const tag of tags) {
        counts[tag] = (counts[tag] ?? 0) + 1;
      }
    } catch { /* skip malformed */ }
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([category, count]) => ({ category: `#${category}`, count }));
}
```

Add to `LocalAccountRepo` if missing:

```typescript
async findTopByObsCount(limit: number): Promise<any[]> {
  return this.store.all(
    `SELECT * FROM accounts ORDER BY obs_count DESC LIMIT ?`,
    [limit],
  );
}

async count(): Promise<number> {
  const rows = await this.store.all(`SELECT COUNT(*) as c FROM accounts`);
  return rows[0]?.c ?? 0;
}
```

Add to `ConfigManager` if missing:

```typescript
async get(key: string): Promise<any> {
  const result = await chrome.storage.local.get(key);
  return result[key] ?? null;
}

async set(key: string, value: any): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}
```

- [ ] **Step 4: Rebuild extension**

```bash
cd extension && npm run build
```

- [ ] **Step 5: Commit**

```bash
git add extension/src/background/service-worker.ts extension/src/repositories/
git commit -m "feat(extension): add RPC handlers for Shield dashboard — stats, observations, accounts, settings"
```

---

## Task 3: useShieldRpc Hook

**Files:**

- Create: `apps/dashboard/src/features/shield/hooks/useShieldRpc.ts`

- [ ] **Step 1: Create the hook**

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

type RpcResponse<T> = {
  data: T | null;
  error: string | null;
};

const STALE_TIMES: Record<string, number> = {
  getStats: 10_000, // 10s
  getObservations: 15_000, // 15s
  getAccounts: 30_000, // 30s
  getNarratives: 30_000,
  getCoActionAlerts: 15_000,
  getSettings: 60_000, // 1min
  getSourceBreakdown: 30_000,
};

let callIdCounter = 0;

function rpc<T>(method: string, params?: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    const callId = `rpc-${++callIdCounter}`;

    function handler(event: MessageEvent) {
      if (event.source !== window) return;
      if (event.data?.type !== 'dissipate:rpc-response') return;
      if (event.data.callId !== callId) return;

      window.removeEventListener('message', handler);

      if (event.data.error) {
        reject(new Error(event.data.error));
      } else {
        resolve(event.data.data as T);
      }
    }

    window.addEventListener('message', handler);

    // Timeout after 5 seconds
    setTimeout(() => {
      window.removeEventListener('message', handler);
      reject(new Error(`RPC timeout: ${method}`));
    }, 5000);

    window.postMessage(
      {
        type: 'dissipate:rpc',
        callId,
        method,
        params: params ?? {},
      },
      '*'
    );
  });
}

export function useShieldRpc<T = unknown>(
  method: string,
  params?: Record<string, unknown>,
  options?: { enabled?: boolean }
) {
  return useQuery<T>({
    queryKey: ['shield', method, params],
    queryFn: () => rpc<T>(method, params),
    staleTime: STALE_TIMES[method] ?? 15_000,
    retry: false,
    enabled: options?.enabled ?? true,
  });
}

export function useShieldMutation<T = unknown>(method: string) {
  const queryClient = useQueryClient();

  return useMutation<T, Error, Record<string, unknown>>({
    mutationFn: (params) => rpc<T>(method, params),
    onSuccess: () => {
      // Invalidate settings queries after mutation
      queryClient.invalidateQueries({ queryKey: ['shield', 'getSettings'] });
    },
  });
}

export { rpc as shieldRpc };
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/shield/hooks/useShieldRpc.ts
git commit -m "feat(shield): add useShieldRpc React Query hook for extension RPC"
```

---

## Task 4: Shield Workspace Config

**Files:**

- Create: `apps/dashboard/src/features/shield/shield.workspace.ts`

- [ ] **Step 1: Create workspace config**

Follow the exact pattern from `features/home/home.workspace.ts`:

```typescript
import type {
  PanelDefinition,
  LayoutPresetDefinition,
} from '@/shared/components/DockviewWorkspace';

export const SHIELD_PANELS: PanelDefinition[] = [
  {
    id: 'shield-status',
    title: 'Shield Status',
    description: 'Active/inactive indicator, version, tier, observation count',
    category: 'Overview',
    icon: 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    id: 'shield-health',
    title: 'Feed Health',
    description: 'Health score gauge with trend indicator',
    category: 'Overview',
    icon: 'M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z',
  },
  {
    id: 'shield-insights',
    title: 'Shield Insights',
    description: 'Threats blocked, links intercepted, protection summary',
    category: 'Overview',
    icon: 'M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5',
  },
  {
    id: 'shield-threats',
    title: 'Threat Feed',
    description: 'Real-time flagged items with severity and type',
    category: 'Threats',
    icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z',
  },
  {
    id: 'shield-accounts',
    title: 'Watchlist',
    description: 'Suspicious accounts sorted by risk score',
    category: 'Threats',
    icon: 'M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z',
  },
  {
    id: 'shield-narratives',
    title: 'Narrative Exposure',
    description: 'Narratives in your feed with content type breakdown',
    category: 'Analysis',
    icon: 'M12 7.5h1.5m-1.5 3h1.5m-7.5 3h7.5m-7.5 3h7.5m3-9h3.375c.621 0 1.125.504 1.125 1.125V18a2.25 2.25 0 01-2.25 2.25M16.5 7.5V18a2.25 2.25 0 002.25 2.25M16.5 7.5V4.875c0-.621-.504-1.125-1.125-1.125H4.125C3.504 3.75 3 4.254 3 4.875V18a2.25 2.25 0 002.25 2.25h13.5M6 7.5h3v3H6v-3z',
  },
  {
    id: 'shield-filters',
    title: 'Filter Rules',
    description: 'Rule-based filter engine with wildcards and entity matching',
    category: 'Settings',
    icon: 'M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 01-.659 1.591l-5.432 5.432a2.25 2.25 0 00-.659 1.591v2.927a2.25 2.25 0 01-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 00-.659-1.591L3.659 7.409A2.25 2.25 0 013 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0112 3z',
  },
  {
    id: 'shield-notifications',
    title: 'Notifications',
    description: 'Configure alert types and severity thresholds',
    category: 'Settings',
    icon: 'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0',
  },
  {
    id: 'shield-platforms',
    title: 'Platform Breakdown',
    description: 'Observations by platform',
    category: 'Analysis',
    icon: 'M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z',
  },
  {
    id: 'shield-timeline',
    title: 'Observation Timeline',
    description: 'Collection activity over the last 24 hours',
    category: 'Analysis',
    icon: 'M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941',
  },
  {
    id: 'shield-network',
    title: 'Network Mini',
    description: 'Ego network of accounts you interact with',
    category: 'Analysis',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
  },
  {
    id: 'shield-sources',
    title: 'Source Analysis',
    description: 'Breakdown by posting client — bot detection signal',
    category: 'Analysis',
    icon: 'M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5',
  },
];

export const SHIELD_PRESETS: LayoutPresetDefinition[] = [
  {
    key: 'control-panel',
    name: 'Control Panel',
    description: 'Security dashboard with status, threats, and controls',
    icon: 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
  },
  {
    key: 'analyst',
    name: 'Analyst',
    description: 'Data-dense layout with all analysis panels',
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9zm3.75 11.625a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
  },
  {
    key: 'minimal',
    name: 'Minimal',
    description: 'Quick glance — status, health, and threats only',
    icon: 'M3.75 9h16.5m-16.5 6.75h16.5',
  },
];

// Build preset layouts — implement per DockviewWorkspace pattern
export function buildShieldPreset(api: any, key: string): void {
  // Preset layout construction delegated to DockviewWorkspace
  // Each preset key maps to a panel arrangement
}

export const guestPanels = ['shield-status', 'shield-health', 'shield-threats'];
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/shield/shield.workspace.ts
git commit -m "feat(shield): add workspace config — 12 panels, 3 presets, guest panels"
```

---

## Task 5: Shield Page Component

**Files:**

- Create: `apps/dashboard/src/features/shield/shield.page.tsx`
- Create: `apps/dashboard/src/features/shield/panels/index.ts`
- Modify: `apps/dashboard/src/app/shield/page.tsx`

- [ ] **Step 1: Create panel registry (with placeholder components for Plan B panels)**

Create `apps/dashboard/src/features/shield/panels/index.ts`:

```typescript
import { ShieldStatusPanel } from './ShieldStatusPanel';
import { FeedHealthPanel } from './FeedHealthPanel';
import { ShieldInsightsPanel } from './ShieldInsightsPanel';

// Plan B panels — placeholder until implemented
const PlaceholderPanel = () => (
  <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
    Coming soon
  </div>
);

export const shieldPanelComponents: Record<string, React.FC> = {
  'shield-status': ShieldStatusPanel,
  'shield-health': FeedHealthPanel,
  'shield-insights': ShieldInsightsPanel,
  'shield-threats': PlaceholderPanel,
  'shield-accounts': PlaceholderPanel,
  'shield-narratives': PlaceholderPanel,
  'shield-filters': PlaceholderPanel,
  'shield-notifications': PlaceholderPanel,
  'shield-platforms': PlaceholderPanel,
  'shield-timeline': PlaceholderPanel,
  'shield-network': PlaceholderPanel,
  'shield-sources': PlaceholderPanel,
};
```

- [ ] **Step 2: Create shield page component**

Create `apps/dashboard/src/features/shield/shield.page.tsx`:

```typescript
'use client';

import dynamic from 'next/dynamic';
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';
import { shieldPanelComponents } from './panels';
import { SHIELD_PANELS, SHIELD_PRESETS, buildShieldPreset, guestPanels } from './shield.workspace';

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then(m => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> },
);

const config: WorkspaceConfig = {
  pageId: 'shield',
  title: 'Shield',
  subtitle: 'Extension firewall',
  components: shieldPanelComponents as any,
  panels: SHIELD_PANELS,
  presets: SHIELD_PRESETS,
  buildPreset: buildShieldPreset,
  defaultPreset: 'control-panel',
};

export function ShieldPageInner() {
  return <DockviewWorkspace config={config} guestPanels={guestPanels} />;
}
```

- [ ] **Step 3: Update the route page to use ShieldPageInner when extension detected**

In `apps/dashboard/src/app/shield/page.tsx`, the page currently shows `InstallPage` or `ActiveDashboard`. Replace the `ActiveDashboard` path with `ShieldPageInner`:

At the top of the file, add:

```typescript
import { ShieldPageInner } from '@/features/shield/shield.page';
```

Then in the `ExtensionPage` default export, change the data branch:

```typescript
if (state === 'not-installed') return <InstallPage />;
if (state === 'installed') return <ShieldPageInner />;
```

Remove the old `ActiveDashboard` component and all its dependencies (it's being replaced by the dockview workspace).

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/features/shield/ apps/dashboard/src/app/shield/page.tsx
git commit -m "feat(shield): wire dockview workspace with ShieldPageInner"
```

---

## Task 6: Shield Status Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/ShieldStatusPanel.tsx`

- [ ] **Step 1: Implement the panel**

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Stats {
  total: number;
  today: number;
  week: number;
  tier: number;
  version: string;
  alerts: number;
}

export function ShieldStatusPanel() {
  const { data: stats, isLoading, error } = useShieldRpc<Stats>('getStats');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-xs text-red-400">Extension unavailable</p>
      </div>
    );
  }

  const isActive = stats.total > 0;

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Status indicator */}
      <div className="flex items-center gap-3">
        <div className="relative">
          <svg className="h-10 w-10" viewBox="0 0 64 64" fill="none">
            <path
              d="M32 4L8 16v16c0 14.4 10.24 27.84 24 32 13.76-4.16 24-17.6 24-32V16L32 4z"
              stroke={isActive ? '#22c55e' : '#6b7280'}
              strokeWidth="2"
              fill="none"
            />
            <path d="M24 32l5.5 5.5L40 26" stroke={isActive ? '#22c55e' : '#6b7280'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {isActive && (
            <div className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          )}
        </div>
        <div>
          <p className={`text-sm font-bold ${isActive ? 'text-emerald-400' : 'text-[var(--text-muted)]'}`}>
            {isActive ? 'ACTIVE' : 'IDLE'}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">v{stats.version} — Tier {stats.tier}</p>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 gap-3 flex-1">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Total</span>
          <p className="text-lg font-mono font-bold text-[var(--text-primary)] mt-1">
            {stats.total >= 1000 ? `${(stats.total / 1000).toFixed(1)}K` : stats.total}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Today</span>
          <p className="text-lg font-mono font-bold text-[var(--accent-primary)] mt-1">{stats.today}</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Alerts</span>
          <p className={`text-lg font-mono font-bold mt-1 ${stats.alerts > 0 ? 'text-red-400' : 'text-[var(--text-muted)]'}`}>
            {stats.alerts}
          </p>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/shield/panels/ShieldStatusPanel.tsx
git commit -m "feat(shield): add ShieldStatusPanel — active/idle indicator with stats"
```

---

## Task 7: Feed Health Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/FeedHealthPanel.tsx`

- [ ] **Step 1: Implement the panel**

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Stats {
  total: number;
  today: number;
  alerts: number;
}

export function FeedHealthPanel() {
  const { data: stats, isLoading } = useShieldRpc<Stats>('getStats');

  if (isLoading || !stats) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
      </div>
    );
  }

  // Health score: inverse of alert ratio. More alerts = lower health.
  const alertRatio = stats.today > 0 ? stats.alerts / stats.today : 0;
  const healthScore = Math.max(0, Math.min(100, Math.round((1 - alertRatio) * 100)));
  const color = healthScore >= 70 ? 'text-emerald-400' : healthScore >= 40 ? 'text-amber-400' : 'text-red-400';
  const barColor = healthScore >= 70 ? 'bg-emerald-400' : healthScore >= 40 ? 'bg-amber-400' : 'bg-red-400';

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
      {/* Score */}
      <div className="text-center">
        <p className={`text-5xl font-mono font-bold ${color}`}>{healthScore}</p>
        <p className="text-[10px] text-[var(--text-muted)] mt-1 uppercase tracking-wider">Feed Health</p>
      </div>

      {/* Bar */}
      <div className="w-full max-w-xs">
        <div className="h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${barColor}`}
            style={{ width: `${healthScore}%` }}
          />
        </div>
      </div>

      {/* Detail */}
      <div className="flex gap-4 text-center">
        <div>
          <p className="text-sm font-mono font-bold text-[var(--text-primary)]">{stats.today}</p>
          <p className="text-[10px] text-[var(--text-muted)]">scanned</p>
        </div>
        <div>
          <p className="text-sm font-mono font-bold text-red-400">{stats.alerts}</p>
          <p className="text-[10px] text-[var(--text-muted)]">flagged</p>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/shield/panels/FeedHealthPanel.tsx
git commit -m "feat(shield): add FeedHealthPanel — health score gauge with alert ratio"
```

---

## Task 8: Shield Insights Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/ShieldInsightsPanel.tsx`

- [ ] **Step 1: Implement the panel**

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Stats {
  total: number;
  today: number;
  alerts: number;
}

interface CoActionAlert {
  text_hash: string;
  author_count: number;
  latest: string;
}

export function ShieldInsightsPanel() {
  const { data: stats } = useShieldRpc<Stats>('getStats');
  const { data: coActions } = useShieldRpc<{ items: CoActionAlert[] }>('getCoActionAlerts');

  const threatsToday = stats?.alerts ?? 0;
  const coordinated = coActions?.items?.length ?? 0;

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Hero stat */}
      <div className="rounded-xl bg-emerald-500/[0.05] border border-emerald-500/20 p-4 text-center">
        <p className="text-[10px] text-emerald-400 uppercase tracking-widest font-bold">Shield Protected You From</p>
        <p className="text-4xl font-mono font-bold text-emerald-400 mt-2">{threatsToday}</p>
        <p className="text-xs text-[var(--text-secondary)] mt-1">threats today</p>
      </div>

      {/* Breakdown */}
      <div className="grid grid-cols-2 gap-3 flex-1">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-red-400" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Flagged</span>
          </div>
          <p className="text-lg font-mono font-bold text-red-400">{threatsToday}</p>
          <p className="text-[10px] text-[var(--text-muted)]">suspicious items</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Coordinated</span>
          </div>
          <p className="text-lg font-mono font-bold text-amber-400">{coordinated}</p>
          <p className="text-[10px] text-[var(--text-muted)]">attack patterns</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Scanned</span>
          </div>
          <p className="text-lg font-mono font-bold text-[var(--accent-primary)]">{stats?.today ?? 0}</p>
          <p className="text-[10px] text-[var(--text-muted)]">observations today</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-purple-400" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Total</span>
          </div>
          <p className="text-lg font-mono font-bold text-purple-400">
            {(stats?.total ?? 0) >= 1000 ? `${((stats?.total ?? 0) / 1000).toFixed(1)}K` : stats?.total ?? 0}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">all time</p>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/shield/panels/ShieldInsightsPanel.tsx
git commit -m "feat(shield): add ShieldInsightsPanel — 'protected you from N threats' hero stats"
```

---

## Task 9: Rebuild, Reload, Verify

- [ ] **Step 1: Rebuild extension**

```bash
cd extension && npm run build
```

Reload extension in `chrome://extensions`.

- [ ] **Step 2: Restart dashboard**

```bash
docker compose -f docker-compose.dev.yml up -d --force-recreate dashboard
```

- [ ] **Step 3: Navigate to /shield**

Open `http://localhost:3002/shield` with the extension installed and active on X.com.

Expected: Dockview workspace with 3 working panels (Status, Health, Insights) showing real data from the extension, and 9 placeholder panels.

- [ ] **Step 4: Commit any fixes**

```bash
git add -A && git commit -m "fix(shield): address integration issues from verification"
```
