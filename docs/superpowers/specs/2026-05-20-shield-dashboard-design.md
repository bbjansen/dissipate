# Shield Dashboard — Design Spec

**Date:** 2026-05-20
**Status:** Draft
**Depends on:** Extension bridge (dashboard-bridge.ts), Extension data collection (wa-sqlite)

---

## Context

Shield is the extension's active dashboard on the Dissipate platform (`/shield`). When the extension is detected, this page transforms from an install landing into a full security control panel showing real-time data from the extension's local database, with filter controls and notification settings.

The extension already collects observations (GraphQL interception), stores them locally (wa-sqlite + OPFS), runs co-action detection, and tracks accounts. Shield surfaces all of this through the existing dockview workspace architecture.

## Architecture

**Dockview workspace** — same as every other page. Strong default `control-panel` preset that feels like a security dashboard out of the box. Power users can rearrange.

**Data flows from extension to dashboard via the bridge protocol:**

```
Dashboard panel
  → useShieldRpc('getObservations', { limit: 50 })
  → window.postMessage({ type: 'dissipate:rpc', method: 'getObservations', params: { limit: 50 } })
  → dashboard-bridge.ts receives, forwards via chrome.runtime.sendMessage
  → service-worker.ts handles, queries wa-sqlite
  → response flows back the same path
  → panel renders data
```

Each panel fetches its own data independently via React Query + the RPC hook.

---

## Bridge Protocol

### Request/Response Format

**Dashboard → Bridge:**

```typescript
{ type: 'dissipate:rpc', method: string, params?: Record<string, unknown> }
```

**Bridge → Dashboard:**

```typescript
{ type: 'dissipate:rpc-response', method: string, data: unknown, error?: string }
```

### RPC Methods

| Method               | Params                                  | Returns                                             | Description                                                 |
| -------------------- | --------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------- |
| `ping`               | —                                       | `{ version, capabilities }`                         | Extension detection                                         |
| `getStats`           | —                                       | `ExtensionStats`                                    | Totals, today/week counts, platform breakdown, alerts, tier |
| `getObservations`    | `{ limit?, offset?, sortBy?, filter? }` | `{ items: Observation[], total }`                   | Paginated observations from local DB                        |
| `getAccounts`        | `{ limit?, sortBy? }`                   | `{ items: Account[], total }`                       | Accounts sorted by risk score                               |
| `getNarratives`      | —                                       | `{ items: { category, count, trend }[] }`           | Narrative category aggregation                              |
| `getCoActionAlerts`  | —                                       | `{ items: { textHash, authorCount, timestamp }[] }` | Temporal co-action detections                               |
| `getSettings`        | —                                       | `{ tier, filters, notifications }`                  | Current extension settings                                  |
| `updateSettings`     | `{ filters?, notifications? }`          | `{ ok: true }`                                      | Save settings to chrome.storage                             |
| `getSourceBreakdown` | —                                       | `{ items: { source, count, flagged }[] }`           | Observations grouped by source_app                          |
| `getNetworkGraph`    | `{ limit? }`                            | `{ nodes: Node[], edges: Edge[] }`                  | Ego network of interacted accounts                          |

### Dashboard Hook

```typescript
function useShieldRpc<T>(
  method: string,
  params?: Record<string, unknown>
): {
  data: T | undefined;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
};
```

Wraps the postMessage RPC in React Query. Each panel calls this with its method. Auto-refreshes based on staleTime per method.

---

## Workspace Configuration

### Panels (12)

| Panel ID               | Title                | Category | RPC Method                                                    | Description                                                                                                                                                                                             |
| ---------------------- | -------------------- | -------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shield-status`        | Shield Status        | Overview | `getStats`                                                    | Active/inactive indicator, version, tier badge, observation count, uptime. Large shield icon with animated pulse when active. Green/amber/red state.                                                    |
| `shield-health`        | Feed Health          | Overview | `getStats`                                                    | Health score gauge (0-100) with color gradient and trend arrow. Derived from ratio of flagged to total observations.                                                                                    |
| `shield-insights`      | Shield Insights      | Overview | `getStats` + `getCoActionAlerts`                              | "Shield protected you from N threats today." Breakdown: threats blocked, malicious links intercepted, coordinated attacks detected, suspicious accounts flagged. The hero conversion metric.            |
| `shield-threats`       | Threat Feed          | Threats  | `getObservations` (filtered to flagged) + `getCoActionAlerts` | Scrollable list of flagged items. Severity badge, type icon (bot/scam/phishing/coordination), text excerpt, timestamp, author pseudonym. Sorted newest first. Auto-refreshes every 30s.                 |
| `shield-accounts`      | Watchlist            | Threats  | `getAccounts`                                                 | Table of suspicious accounts sorted by combined score. Columns: pseudonym, platform, automation score bar, coordination score bar, observation count, last seen. Clickable rows link to main dashboard. |
| `shield-narratives`    | Narrative Exposure   | Analysis | `getNarratives` + `getObservations`                           | Narrative categories with counts, trend arrows, and content type breakdown (text/image/video/links). Media category clustering. Flagged narratives highlighted.                                         |
| `shield-filters`       | Filter Rules         | Settings | `getSettings` / `updateSettings`                              | Rule-based filter engine (see Filter Rules section below).                                                                                                                                              |
| `shield-notifications` | Notifications        | Settings | `getSettings` / `updateSettings`                              | Alert type toggles, severity threshold slider.                                                                                                                                                          |
| `shield-platforms`     | Platform Breakdown   | Analysis | `getStats`                                                    | Donut chart of observations by platform. Currently X-only but multi-platform ready.                                                                                                                     |
| `shield-timeline`      | Observation Timeline | Analysis | `getObservations` (time-series)                               | Line chart of observation counts over 24h, binned by hour.                                                                                                                                              |
| `shield-network`       | Network Mini         | Analysis | `getNetworkGraph`                                             | Small force-directed graph of accounts you interact with, colored by risk score. Ego network visualization.                                                                                             |
| `shield-sources`       | Source Analysis      | Analysis | `getSourceBreakdown`                                          | Breakdown by source_app (Twitter Web App, TweetDeck, API bots, etc.). Unusual sources flagged. Bot detection signal.                                                                                    |

### Presets (3)

**control-panel** (default):

```
┌──────────────┬──────────────┬──────────────┐
│ Shield Status│ Feed Health  │Shield Insights│
├──────────────┴──────────────┤──────────────┤
│       Threat Feed           │  Watchlist   │
├─────────────────────────────┤              │
│    Filter Rules             │              │
└─────────────────────────────┴──────────────┘
```

6 panels. Control panel feel — status at top, threats in middle, controls at bottom.

**analyst:**

```
┌──────────┬──────────┬──────────┬──────────┐
│  Status  │  Health  │ Insights │ Sources  │
├──────────┴──────────┤──────────┴──────────┤
│    Threat Feed      │    Watchlist        │
├─────────────────────┤─────────────────────┤
│   Narratives        │   Network Mini      │
├─────────────────────┴─────────────────────┤
│   Observation Timeline                    │
└───────────────────────────────────────────┘
```

10 panels. Data-dense for power users.

**minimal:**

```
┌─────────────────────┬─────────────────────┐
│   Shield Status     │    Feed Health      │
├─────────────────────┴─────────────────────┤
│            Threat Feed                    │
└───────────────────────────────────────────┘
```

3 panels. Quick glance.

### Guest Panels

When extension not detected: `['shield-status', 'shield-health', 'shield-threats']`

These show the install landing content inside each panel shell. Other panels show AuthGate with "Install the extension to unlock this panel."

---

## Filter Rules Engine

The Filter Controls panel provides a rule-based system for users to configure what the extension hides/flags in their feed.

### Rule Types

| Type               | Syntax                                | Examples                      |
| ------------------ | ------------------------------------- | ----------------------------- |
| Score threshold    | `automation_score > 0.7`              | Flag high-automation accounts |
| Account age        | `account_age < 30d`                   | Flag new accounts             |
| Follower threshold | `followers < 10`                      | Flag low-follower accounts    |
| Text wildcard      | `text:*crypto*`, `text:*airdrop*`     | Match tweet content patterns  |
| Country/Region     | `location:russia`, `location:iran`    | Inferred from metadata        |
| Handle exact       | `@specificbot`                        | Block/allow specific accounts |
| Entity             | `entity:binance`, `entity:trump`      | Entity-based from enrichment  |
| Content type       | `has:links`, `has:media`, `is:repost` | Structural filters            |
| Coordination       | `coordinated:true`, `co_action > 3`   | Coordination detection flags  |
| Source app         | `source:api`, `source:tweetdeck`      | Bot source detection          |

### Rule Actions

Each rule maps to an action:

- **Flag** — highlight in threat feed, show warning badge on tweet
- **Hide** — remove from timeline via DOM manipulation (future extension feature)
- **Allow** — whitelist, never flag regardless of other rules

### Rule Storage

Rules are saved to `chrome.storage.local` via `updateSettings`. Format:

```typescript
interface FilterRule {
  id: string;
  type: string;
  operator: string;
  value: string;
  action: 'flag' | 'hide' | 'allow';
  enabled: boolean;
}
```

### UI

- List of active rules with toggle/delete
- "Add Rule" button opens a builder: type dropdown → operator → value input → action selector
- Preset rule templates: "Block all bots (score > 0.7)", "Hide spam links", "Flag new accounts"
- Import/export rules as JSON

---

## Shield Insights — "Saved You From" Metrics

The hero panel that makes Shield's value tangible:

| Metric                 | Calculation                                          | Display                                 |
| ---------------------- | ---------------------------------------------------- | --------------------------------------- |
| Total threats blocked  | Count of flagged observations today                  | Large number + "threats detected today" |
| Bot accounts flagged   | Distinct authors with automation_score > 0.6         | Count with bot icon                     |
| Scam links intercepted | Observations with flagged URLs                       | Count with link icon                    |
| Coordinated attacks    | Co-action alerts (3+ authors, same text, 30s window) | Count with network icon                 |
| Spam filtered          | Observations matching filter rules with action=hide  | Count with filter icon                  |
| Protection streak      | Consecutive days with Shield active                  | "Day 7" badge                           |

Hero stat at top: "Shield protected you from **47 threats** today" with a breakdown row below.

---

## File Structure

```
apps/dashboard/src/features/shield/
├── shield.workspace.ts          — Panel definitions, presets, guestPanels
├── shield.page.tsx              — Page component (same pattern as home.page.tsx)
├── hooks/
│   └── useShieldRpc.ts          — React Query hook wrapping postMessage RPC
├── panels/
│   ├── index.ts                 — Panel component registry
│   ├── ShieldStatusPanel.tsx
│   ├── FeedHealthPanel.tsx
│   ├── ShieldInsightsPanel.tsx
│   ├── ThreatFeedPanel.tsx
│   ├── WatchlistPanel.tsx
│   ├── NarrativeExposurePanel.tsx
│   ├── FilterRulesPanel.tsx
│   ├── NotificationsPanel.tsx
│   ├── PlatformBreakdownPanel.tsx
│   ├── ObservationTimelinePanel.tsx
│   ├── NetworkMiniPanel.tsx
│   └── SourceAnalysisPanel.tsx
└── components/
    ├── FilterRuleBuilder.tsx    — Add/edit rule modal
    └── ThreatRow.tsx            — Reusable threat feed item
```

Extension changes:

```
extension/src/
├── content-scripts/
│   └── dashboard-bridge.ts     — Expand with RPC routing
└── background/
    └── service-worker.ts       — Add RPC method handlers
```

---

## Extension Bridge Changes

### dashboard-bridge.ts

Replace the current ping/request-data handler with a generic RPC router:

```typescript
window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  if (event.data?.type !== 'dissipate:rpc') return;

  const { method, params } = event.data;

  chrome.runtime.sendMessage({ type: 'RPC', method, params }, (response) => {
    window.postMessage(
      {
        type: 'dissipate:rpc-response',
        method,
        data: response?.data ?? null,
        error: response?.error ?? chrome.runtime.lastError?.message,
      },
      '*'
    );
  });
});
```

### service-worker.ts

Add RPC routing to the existing message handler:

```typescript
case 'RPC': {
  const { method, params } = message.payload;
  const result = await handleRpc(method, params);
  return { handled: true, data: result };
}
```

`handleRpc` dispatches to specific handlers that query wa-sqlite:

- `getStats` → existing GET_STATS logic
- `getObservations` → `SELECT * FROM observations ORDER BY observed_at DESC LIMIT ? OFFSET ?`
- `getAccounts` → `SELECT * FROM accounts ORDER BY (obs_count * some_weight) DESC LIMIT ?`
- `getNarratives` → aggregate from observations (hashtags + text patterns)
- `getCoActionAlerts` → existing co-action detection query
- `getSettings` / `updateSettings` → chrome.storage.local
- `getSourceBreakdown` → `SELECT source_app, COUNT(*) FROM observations GROUP BY source_app`
- `getNetworkGraph` → build from accounts + observations (author → replied_to edges)

---

## Out of Scope

- DOM manipulation / auto-hide (future extension feature — Shield shows what WOULD be filtered)
- Notification push system (future — for now, just settings UI)
- Account risk badges overlaid on X.com (future extension feature)
- Multi-platform support (extension is X-only currently)
- Filter rule evaluation in the extension (future — for now, rules are saved but not enforced)
