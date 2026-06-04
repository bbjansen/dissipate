# Shield Dashboard — Plan B: Remaining 9 Panels

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the remaining 9 Shield panels — threats, watchlist, narratives, filters, notifications, platforms, timeline, network, sources. Each is independent and can be built in parallel.

**Architecture:** Each panel is a standalone React component in `features/shield/panels/` that calls `useShieldRpc()` with its specific RPC method. All panels follow the existing dashboard component patterns (same card styles, typography, chart patterns). Register each in the panel index as it's completed.

**Tech Stack:** React, React Query (via useShieldRpc), Tailwind CSS, Recharts (for charts), existing dashboard design system.

**Depends on:** Plan A must be complete (RPC bridge, useShieldRpc hook, workspace config, page wiring).

**Spec:** `docs/superpowers/specs/2026-05-20-shield-dashboard-design.md`

---

## File Map

All files are in `apps/dashboard/src/features/shield/panels/`. Each task creates one panel file and updates the index.

| File                           | Panel                                       |
| ------------------------------ | ------------------------------------------- |
| `ThreatFeedPanel.tsx`          | Scrollable flagged items with severity/type |
| `WatchlistPanel.tsx`           | Suspicious accounts table                   |
| `NarrativeExposurePanel.tsx`   | Narrative categories with bars and trends   |
| `FilterRulesPanel.tsx`         | Rule-based filter engine UI                 |
| `NotificationsPanel.tsx`       | Alert type toggles and thresholds           |
| `PlatformBreakdownPanel.tsx`   | Donut chart by platform                     |
| `ObservationTimelinePanel.tsx` | 24h line chart                              |
| `NetworkMiniPanel.tsx`         | Ego network force graph                     |
| `SourceAnalysisPanel.tsx`      | Source app breakdown                        |

Also modify: `apps/dashboard/src/features/shield/panels/index.ts` (replace placeholders)

---

## Task 1: Threat Feed Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/ThreatFeedPanel.tsx`
- Modify: `apps/dashboard/src/features/shield/panels/index.ts`

- [ ] **Step 1: Implement ThreatFeedPanel**

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Observation {
  id: number;
  platform: string;
  post_id_hash: string;
  author_id_hash: string;
  observed_at: string;
  obs_type: string;
  text_excerpt: string;
  text_length: number;
  likes: number;
  reposts: number;
  replies: number;
  views: number;
  has_url: number;
  has_media: number;
  hashtags_json: string;
}

interface CoActionAlert {
  text_hash: string;
  author_count: number;
  latest: string;
}

function SeverityBadge({ level }: { level: 'high' | 'medium' | 'low' }) {
  const styles = {
    high: 'bg-red-500/20 text-red-400',
    medium: 'bg-amber-500/20 text-amber-400',
    low: 'bg-gray-500/20 text-[var(--text-muted)]',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${styles[level]}`}>
      {level}
    </span>
  );
}

function inferSeverity(obs: Observation): 'high' | 'medium' | 'low' {
  if (obs.has_url && obs.views > 1000) return 'high';
  if (obs.reposts > 10 || obs.has_media) return 'medium';
  return 'low';
}

function inferType(obs: Observation): string {
  if (obs.has_url) return 'Link';
  if (obs.obs_type === 'repost') return 'Repost';
  if (obs.reposts > 5) return 'Viral';
  return 'Post';
}

export function ThreatFeedPanel() {
  const { data: obsData, isLoading } = useShieldRpc<{ items: Observation[]; total: number }>(
    'getObservations',
    { limit: 30 },
  );
  const { data: coActions } = useShieldRpc<{ items: CoActionAlert[] }>('getCoActionAlerts');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-red-400 border-t-transparent" />
      </div>
    );
  }

  const items = obsData?.items ?? [];
  const alerts = coActions?.items ?? [];

  return (
    <div className="h-full overflow-y-auto">
      {/* Co-action alerts at top */}
      {alerts.length > 0 && (
        <div className="border-b border-[var(--border-primary)] p-3 space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-red-400">Coordinated Activity</span>
          {alerts.slice(0, 3).map((a) => (
            <div key={a.text_hash} className="flex items-center gap-2 rounded-lg bg-red-500/[0.05] border border-red-500/20 px-3 py-2">
              <div className="h-2 w-2 rounded-full bg-red-400 animate-pulse shrink-0" />
              <span className="text-xs text-[var(--text-secondary)] flex-1">
                {a.author_count} accounts posted identical content
              </span>
              <span className="text-[10px] text-[var(--text-muted)] font-mono">
                {new Date(a.latest).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Observation feed */}
      <div className="divide-y divide-[var(--border-primary)]">
        {items.map((obs) => {
          const severity = inferSeverity(obs);
          const type = inferType(obs);
          return (
            <div key={obs.id} className="px-3 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors">
              <div className="flex items-center gap-2 mb-1">
                <SeverityBadge level={severity} />
                <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">{type}</span>
                <span className="flex-1" />
                <span className="text-[10px] text-[var(--text-muted)] font-mono">
                  {new Date(obs.observed_at).toLocaleTimeString()}
                </span>
              </div>
              {obs.text_excerpt && (
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">{obs.text_excerpt}</p>
              )}
              <div className="flex items-center gap-3 mt-1.5">
                <span className="text-[10px] text-[var(--text-muted)] font-mono">{obs.author_id_hash.slice(0, 10)}...</span>
                <span className="text-[10px] text-[var(--text-muted)]">{obs.likes} likes</span>
                <span className="text-[10px] text-[var(--text-muted)]">{obs.reposts} reposts</span>
                {obs.views > 0 && <span className="text-[10px] text-[var(--text-muted)]">{obs.views > 1000 ? `${(obs.views / 1000).toFixed(1)}K` : obs.views} views</span>}
              </div>
            </div>
          );
        })}
        {items.length === 0 && (
          <div className="flex items-center justify-center py-12 text-xs text-[var(--text-muted)]">
            No observations yet — browse X.com to start collecting
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Update panel index — replace placeholder for shield-threats**

In `panels/index.ts`, replace the `PlaceholderPanel` import for `shield-threats`:

```typescript
import { ThreatFeedPanel } from './ThreatFeedPanel';
// ...
'shield-threats': ThreatFeedPanel,
```

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/features/shield/panels/ThreatFeedPanel.tsx apps/dashboard/src/features/shield/panels/index.ts
git commit -m "feat(shield): add ThreatFeedPanel — flagged observations with co-action alerts"
```

---

## Task 2: Watchlist Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/WatchlistPanel.tsx`

- [ ] **Step 1: Implement WatchlistPanel**

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Account {
  author_id_hash: string;
  platform: string;
  first_seen_at: string;
  last_seen_at: string;
  obs_count: number;
  followers: number | null;
  following: number | null;
}

export function WatchlistPanel() {
  const { data, isLoading } = useShieldRpc<{ items: Account[]; total: number }>('getAccounts', { limit: 20 });

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
      </div>
    );
  }

  const accounts = data?.items ?? [];

  return (
    <div className="h-full overflow-y-auto">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-[var(--bg-secondary)]">
          <tr className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            <th className="text-left px-3 py-2 font-semibold">Account</th>
            <th className="text-left px-3 py-2 font-semibold">Platform</th>
            <th className="text-right px-3 py-2 font-semibold">Observations</th>
            <th className="text-right px-3 py-2 font-semibold">Last Seen</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-primary)]">
          {accounts.map((acc) => (
            <tr key={acc.author_id_hash} className="hover:bg-[var(--bg-card-hover)] transition-colors">
              <td className="px-3 py-2 font-mono text-[var(--text-secondary)]">
                {acc.author_id_hash.slice(0, 12)}...
              </td>
              <td className="px-3 py-2 text-[var(--text-muted)]">{acc.platform}</td>
              <td className="px-3 py-2 text-right font-mono text-[var(--accent-primary)]">{acc.obs_count}</td>
              <td className="px-3 py-2 text-right text-[var(--text-muted)]">
                {new Date(acc.last_seen_at).toLocaleDateString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {accounts.length === 0 && (
        <div className="flex items-center justify-center py-12 text-xs text-[var(--text-muted)]">
          No accounts tracked yet
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Update index, commit**

```bash
# Add import and replace placeholder in index.ts
git add apps/dashboard/src/features/shield/panels/
git commit -m "feat(shield): add WatchlistPanel — tracked accounts table"
```

---

## Task 3: Narrative Exposure Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/NarrativeExposurePanel.tsx`

- [ ] **Step 1: Implement NarrativeExposurePanel**

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface NarrativeItem {
  category: string;
  count: number;
}

export function NarrativeExposurePanel() {
  const { data, isLoading } = useShieldRpc<{ items: NarrativeItem[] }>('getNarratives');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-purple-400 border-t-transparent" />
      </div>
    );
  }

  const items = data?.items ?? [];
  const maxCount = Math.max(...items.map(i => i.count), 1);

  return (
    <div className="h-full overflow-y-auto p-4">
      {items.length === 0 ? (
        <div className="flex items-center justify-center h-full text-xs text-[var(--text-muted)]">
          No narratives detected yet
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div key={n.category} className="flex items-center gap-3">
              <span className="text-xs text-[var(--text-secondary)] flex-1 truncate">{n.category}</span>
              <div className="h-1.5 w-32 rounded-full bg-[var(--bg-subtle)] overflow-hidden shrink-0">
                <div
                  className="h-full rounded-full bg-purple-400 transition-all"
                  style={{ width: `${(n.count / maxCount) * 100}%` }}
                />
              </div>
              <span className="text-xs font-mono text-[var(--text-primary)] w-8 text-right shrink-0">{n.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Update index, commit**

```bash
git add apps/dashboard/src/features/shield/panels/
git commit -m "feat(shield): add NarrativeExposurePanel — hashtag categories with bars"
```

---

## Task 4: Filter Rules Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/FilterRulesPanel.tsx`

- [ ] **Step 1: Implement FilterRulesPanel**

```typescript
'use client';

import { useState } from 'react';
import { useShieldRpc, useShieldMutation } from '../hooks/useShieldRpc';

interface FilterRule {
  id: string;
  type: string;
  operator: string;
  value: string;
  action: 'flag' | 'hide' | 'allow';
  enabled: boolean;
}

interface Settings {
  tier: number;
  filters: FilterRule[];
  notifications: Record<string, unknown>;
}

const PRESET_RULES: Omit<FilterRule, 'id'>[] = [
  { type: 'automation_score', operator: '>', value: '0.7', action: 'flag', enabled: true },
  { type: 'account_age', operator: '<', value: '30', action: 'flag', enabled: true },
  { type: 'text', operator: 'contains', value: '*airdrop*', action: 'hide', enabled: false },
  { type: 'text', operator: 'contains', value: '*giveaway*', action: 'hide', enabled: false },
  { type: 'source', operator: '=', value: 'api', action: 'flag', enabled: true },
];

const ACTION_STYLES = {
  flag: 'bg-amber-500/20 text-amber-400',
  hide: 'bg-red-500/20 text-red-400',
  allow: 'bg-emerald-500/20 text-emerald-400',
};

export function FilterRulesPanel() {
  const { data: settings, isLoading } = useShieldRpc<Settings>('getSettings');
  const updateMutation = useShieldMutation('updateSettings');
  const [showPresets, setShowPresets] = useState(false);

  const rules = settings?.filters ?? [];

  function toggleRule(id: string) {
    const updated = rules.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r);
    updateMutation.mutate({ filters: updated });
  }

  function removeRule(id: string) {
    const updated = rules.filter(r => r.id !== id);
    updateMutation.mutate({ filters: updated });
  }

  function addPreset(preset: Omit<FilterRule, 'id'>) {
    const newRule: FilterRule = { ...preset, id: `rule-${Date.now()}` };
    updateMutation.mutate({ filters: [...rules, newRule] });
    setShowPresets(false);
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
          {rules.length} rules
        </span>
        <button
          type="button"
          onClick={() => setShowPresets(!showPresets)}
          className="text-[10px] font-semibold text-[var(--accent-primary)] hover:underline"
        >
          + Add Rule
        </button>
      </div>

      {/* Preset selector */}
      {showPresets && (
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-subtle)] p-3 space-y-2">
          <span className="text-[10px] text-[var(--text-muted)]">Quick add:</span>
          {PRESET_RULES.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => addPreset(p)}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] transition-colors text-left"
            >
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${ACTION_STYLES[p.action]}`}>
                {p.action}
              </span>
              <span>{p.type} {p.operator} {p.value}</span>
            </button>
          ))}
        </div>
      )}

      {/* Rules list */}
      <div className="space-y-1.5">
        {rules.map((rule) => (
          <div
            key={rule.id}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 transition-all ${
              rule.enabled
                ? 'border-[var(--border-primary)] bg-[var(--bg-card)]'
                : 'border-transparent bg-[var(--bg-subtle)] opacity-50'
            }`}
          >
            <button
              type="button"
              onClick={() => toggleRule(rule.id)}
              className={`h-4 w-4 rounded border shrink-0 flex items-center justify-center transition-colors ${
                rule.enabled ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]' : 'border-[var(--border-primary)]'
              }`}
            >
              {rule.enabled && (
                <svg className="h-2.5 w-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              )}
            </button>
            <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0 ${ACTION_STYLES[rule.action]}`}>
              {rule.action}
            </span>
            <span className="text-xs text-[var(--text-secondary)] flex-1 truncate">
              {rule.type} {rule.operator} {rule.value}
            </span>
            <button
              type="button"
              onClick={() => removeRule(rule.id)}
              className="text-[var(--text-muted)] hover:text-red-400 transition-colors shrink-0"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        ))}
      </div>

      {rules.length === 0 && !showPresets && (
        <div className="text-center py-8">
          <p className="text-xs text-[var(--text-muted)]">No filter rules configured</p>
          <button
            type="button"
            onClick={() => setShowPresets(true)}
            className="mt-2 text-[10px] font-semibold text-[var(--accent-primary)] hover:underline"
          >
            Add your first rule
          </button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Update index, commit**

```bash
git add apps/dashboard/src/features/shield/panels/
git commit -m "feat(shield): add FilterRulesPanel — rule-based filter engine with presets"
```

---

## Task 5: Notifications Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/NotificationsPanel.tsx`

- [ ] **Step 1: Implement NotificationsPanel**

```typescript
'use client';

import { useShieldRpc, useShieldMutation } from '../hooks/useShieldRpc';

interface Settings {
  tier: number;
  filters: unknown[];
  notifications: {
    bot_detected?: boolean;
    scam_link?: boolean;
    coordinated_activity?: boolean;
    new_campaign?: boolean;
    severity_threshold?: number;
  };
}

const ALERT_TYPES = [
  { key: 'bot_detected', label: 'Bot Detected', description: 'When a bot account appears in your timeline', icon: '🤖' },
  { key: 'scam_link', label: 'Scam Link', description: 'When a suspicious URL is detected', icon: '🔗' },
  { key: 'coordinated_activity', label: 'Coordinated Activity', description: 'When co-action patterns are detected', icon: '🎯' },
  { key: 'new_campaign', label: 'New Campaign', description: 'When a new campaign targets your network', icon: '📡' },
] as const;

export function NotificationsPanel() {
  const { data: settings, isLoading } = useShieldRpc<Settings>('getSettings');
  const updateMutation = useShieldMutation('updateSettings');

  const notifications = settings?.notifications ?? {};

  function toggle(key: string) {
    const updated = { ...notifications, [key]: !notifications[key as keyof typeof notifications] };
    updateMutation.mutate({ notifications: updated });
  }

  function setThreshold(value: number) {
    updateMutation.mutate({ notifications: { ...notifications, severity_threshold: value } });
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const threshold = (notifications.severity_threshold as number) ?? 50;

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">Alert Types</span>

      <div className="space-y-2">
        {ALERT_TYPES.map(({ key, label, description, icon }) => {
          const enabled = notifications[key as keyof typeof notifications] ?? true;
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggle(key)}
              className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all ${
                enabled
                  ? 'border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/[0.03]'
                  : 'border-[var(--border-primary)] bg-[var(--bg-card)] opacity-60'
              }`}
            >
              <span className="text-base">{icon}</span>
              <div className="flex-1">
                <p className="text-xs font-semibold text-[var(--text-primary)]">{label}</p>
                <p className="text-[10px] text-[var(--text-muted)]">{description}</p>
              </div>
              <div className={`h-5 w-9 rounded-full transition-colors flex items-center px-0.5 ${
                enabled ? 'bg-[var(--accent-primary)]' : 'bg-[var(--bg-subtle)]'
              }`}>
                <div className={`h-4 w-4 rounded-full bg-white transition-transform ${
                  enabled ? 'translate-x-4' : 'translate-x-0'
                }`} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Severity threshold */}
      <div className="pt-2">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">Minimum Severity</span>
          <span className="text-xs font-mono text-[var(--text-primary)]">{threshold}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          className="w-full h-1.5 rounded-full appearance-none bg-[var(--bg-subtle)] accent-[var(--accent-primary)]"
        />
        <div className="flex justify-between mt-1">
          <span className="text-[9px] text-[var(--text-muted)]">All threats</span>
          <span className="text-[9px] text-[var(--text-muted)]">Critical only</span>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Update index, commit**

```bash
git add apps/dashboard/src/features/shield/panels/
git commit -m "feat(shield): add NotificationsPanel — alert type toggles with severity threshold"
```

---

## Task 6: Platform Breakdown Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/PlatformBreakdownPanel.tsx`

- [ ] **Step 1: Implement PlatformBreakdownPanel**

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Stats {
  platforms: { platform: string; count: number }[];
  total: number;
}

const PLATFORM_COLORS: Record<string, string> = {
  x_twitter: 'bg-blue-400',
  x: 'bg-blue-400',
  twitter: 'bg-blue-400',
  reddit: 'bg-orange-400',
  mastodon: 'bg-purple-400',
  bluesky: 'bg-sky-400',
  default: 'bg-gray-400',
};

export function PlatformBreakdownPanel() {
  const { data: stats, isLoading } = useShieldRpc<Stats>('getStats');

  if (isLoading || !stats) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const platforms = stats.platforms ?? [];
  const total = platforms.reduce((sum, p) => sum + p.count, 0) || 1;

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
      {/* Donut-like visualization using stacked bars */}
      <div className="w-full max-w-xs">
        <div className="h-3 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden flex">
          {platforms.map((p) => (
            <div
              key={p.platform}
              className={`h-full ${PLATFORM_COLORS[p.platform] ?? PLATFORM_COLORS.default}`}
              style={{ width: `${(p.count / total) * 100}%` }}
            />
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="space-y-2 w-full max-w-xs">
        {platforms.map((p) => (
          <div key={p.platform} className="flex items-center gap-2">
            <div className={`h-2.5 w-2.5 rounded-full shrink-0 ${PLATFORM_COLORS[p.platform] ?? PLATFORM_COLORS.default}`} />
            <span className="text-xs text-[var(--text-secondary)] flex-1 capitalize">{p.platform.replace('_', ' ')}</span>
            <span className="text-xs font-mono text-[var(--text-primary)]">{p.count}</span>
            <span className="text-[10px] text-[var(--text-muted)]">{Math.round((p.count / total) * 100)}%</span>
          </div>
        ))}
      </div>

      {platforms.length === 0 && (
        <p className="text-xs text-[var(--text-muted)]">No data yet</p>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Update index, commit**

```bash
git add apps/dashboard/src/features/shield/panels/
git commit -m "feat(shield): add PlatformBreakdownPanel — stacked bar with legend"
```

---

## Task 7: Observation Timeline Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/ObservationTimelinePanel.tsx`

- [ ] **Step 1: Implement ObservationTimelinePanel**

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Observation {
  observed_at: string;
}

function binByHour(items: Observation[]): { hour: string; count: number }[] {
  const bins: Record<string, number> = {};
  // Initialize 24 bins
  for (let i = 0; i < 24; i++) {
    const d = new Date(Date.now() - (23 - i) * 60 * 60 * 1000);
    const key = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    bins[key] = 0;
  }

  for (const item of items) {
    const d = new Date(item.observed_at);
    const key = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (key in bins) bins[key]++;
  }

  return Object.entries(bins).map(([hour, count]) => ({ hour, count }));
}

export function ObservationTimelinePanel() {
  const { data, isLoading } = useShieldRpc<{ items: Observation[]; total: number }>(
    'getObservations',
    { limit: 500 },
  );

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const items = data?.items ?? [];
  const bins = binByHour(items);
  const maxCount = Math.max(...bins.map(b => b.count), 1);

  return (
    <div className="h-full flex flex-col p-4">
      <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)] mb-3">Last 24 Hours</span>
      <div className="flex-1 flex items-end gap-px">
        {bins.map((bin, i) => (
          <div key={i} className="flex-1 flex flex-col items-center justify-end" title={`${bin.hour}: ${bin.count}`}>
            <div
              className="w-full rounded-t bg-[var(--accent-primary)] transition-all min-h-[2px]"
              style={{ height: `${Math.max((bin.count / maxCount) * 100, 2)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between mt-2">
        <span className="text-[9px] text-[var(--text-muted)]">24h ago</span>
        <span className="text-[9px] text-[var(--text-muted)]">Now</span>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Update index, commit**

```bash
git add apps/dashboard/src/features/shield/panels/
git commit -m "feat(shield): add ObservationTimelinePanel — 24h bar chart"
```

---

## Task 8: Source Analysis Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/SourceAnalysisPanel.tsx`

- [ ] **Step 1: Implement SourceAnalysisPanel**

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface SourceItem {
  source: string;
  count: number;
}

const SUSPICIOUS_SOURCES = ['api', 'bot', 'automation', 'ifttt', 'zapier', 'buffer'];

export function SourceAnalysisPanel() {
  const { data, isLoading } = useShieldRpc<{ items: SourceItem[] }>('getSourceBreakdown');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const items = data?.items ?? [];
  const maxCount = Math.max(...items.map(i => i.count), 1);

  return (
    <div className="h-full overflow-y-auto p-4 space-y-3">
      {items.length === 0 ? (
        <div className="flex items-center justify-center h-full text-xs text-[var(--text-muted)]">
          No source data yet
        </div>
      ) : (
        items.map((s) => {
          const isSuspicious = SUSPICIOUS_SOURCES.some(sus => s.source.toLowerCase().includes(sus));
          return (
            <div key={s.source} className="flex items-center gap-3">
              {isSuspicious && <div className="h-2 w-2 rounded-full bg-red-400 shrink-0" />}
              {!isSuspicious && <div className="h-2 w-2 rounded-full bg-[var(--text-muted)] shrink-0" />}
              <span className={`text-xs flex-1 truncate ${isSuspicious ? 'text-red-400 font-semibold' : 'text-[var(--text-secondary)]'}`}>
                {s.source || 'Unknown'}
              </span>
              <div className="h-1.5 w-24 rounded-full bg-[var(--bg-subtle)] overflow-hidden shrink-0">
                <div
                  className={`h-full rounded-full ${isSuspicious ? 'bg-red-400' : 'bg-[var(--accent-primary)]'}`}
                  style={{ width: `${(s.count / maxCount) * 100}%` }}
                />
              </div>
              <span className="text-xs font-mono text-[var(--text-primary)] w-8 text-right shrink-0">{s.count}</span>
            </div>
          );
        })
      )}
    </div>
  );
}
```

- [ ] **Step 2: Update index, commit**

```bash
git add apps/dashboard/src/features/shield/panels/
git commit -m "feat(shield): add SourceAnalysisPanel — posting client breakdown with bot flagging"
```

---

## Task 9: Network Mini Panel

**Files:**

- Create: `apps/dashboard/src/features/shield/panels/NetworkMiniPanel.tsx`

- [ ] **Step 1: Implement NetworkMiniPanel**

For now, a simple text-based network view (force graph can be added later with Sigma.js):

```typescript
'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Account {
  author_id_hash: string;
  platform: string;
  obs_count: number;
}

export function NetworkMiniPanel() {
  const { data, isLoading } = useShieldRpc<{ items: Account[]; total: number }>('getAccounts', { limit: 10 });

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const accounts = data?.items ?? [];
  const maxObs = Math.max(...accounts.map(a => a.obs_count), 1);

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-3">
      {accounts.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No network data yet</p>
      ) : (
        <>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
            Your Network — {accounts.length} accounts
          </span>
          {/* Simple bubble layout */}
          <div className="flex flex-wrap justify-center gap-2 max-w-xs">
            {accounts.map((acc) => {
              const size = 24 + Math.round((acc.obs_count / maxObs) * 24);
              return (
                <div
                  key={acc.author_id_hash}
                  className="rounded-full bg-[var(--accent-primary)]/20 border border-[var(--accent-primary)]/30 flex items-center justify-center"
                  style={{ width: size, height: size }}
                  title={`${acc.author_id_hash.slice(0, 10)}... — ${acc.obs_count} observations`}
                >
                  <span className="text-[8px] font-mono text-[var(--accent-primary)]">
                    {acc.obs_count}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Update index, commit**

```bash
git add apps/dashboard/src/features/shield/panels/
git commit -m "feat(shield): add NetworkMiniPanel — bubble network of tracked accounts"
```

---

## Task 10: Update Panel Index — Final Registry

**Files:**

- Modify: `apps/dashboard/src/features/shield/panels/index.ts`

- [ ] **Step 1: Replace all placeholders with real components**

```typescript
import { ShieldStatusPanel } from './ShieldStatusPanel';
import { FeedHealthPanel } from './FeedHealthPanel';
import { ShieldInsightsPanel } from './ShieldInsightsPanel';
import { ThreatFeedPanel } from './ThreatFeedPanel';
import { WatchlistPanel } from './WatchlistPanel';
import { NarrativeExposurePanel } from './NarrativeExposurePanel';
import { FilterRulesPanel } from './FilterRulesPanel';
import { NotificationsPanel } from './NotificationsPanel';
import { PlatformBreakdownPanel } from './PlatformBreakdownPanel';
import { ObservationTimelinePanel } from './ObservationTimelinePanel';
import { NetworkMiniPanel } from './NetworkMiniPanel';
import { SourceAnalysisPanel } from './SourceAnalysisPanel';

export const shieldPanelComponents: Record<string, React.FC> = {
  'shield-status': ShieldStatusPanel,
  'shield-health': FeedHealthPanel,
  'shield-insights': ShieldInsightsPanel,
  'shield-threats': ThreatFeedPanel,
  'shield-accounts': WatchlistPanel,
  'shield-narratives': NarrativeExposurePanel,
  'shield-filters': FilterRulesPanel,
  'shield-notifications': NotificationsPanel,
  'shield-platforms': PlatformBreakdownPanel,
  'shield-timeline': ObservationTimelinePanel,
  'shield-network': NetworkMiniPanel,
  'shield-sources': SourceAnalysisPanel,
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/shield/panels/index.ts
git commit -m "feat(shield): complete panel registry — all 12 panels wired"
```

---

## Task 11: Rebuild and Verify

- [ ] **Step 1: Rebuild extension and restart dashboard**

```bash
cd extension && npm run build
cd .. && docker compose -f docker-compose.dev.yml up -d --force-recreate dashboard
```

- [ ] **Step 2: Test all panels**

Navigate to `http://localhost:3002/shield` with extension active. Verify:

- All 12 panels render without errors
- Panels that need data show "No data yet" gracefully
- Filter Rules panel can add/toggle/remove rules
- Notification panel toggles work
- Switching presets rearranges panels

- [ ] **Step 3: Commit any fixes**

```bash
git add -A && git commit -m "fix(shield): address integration issues from panel verification"
```
