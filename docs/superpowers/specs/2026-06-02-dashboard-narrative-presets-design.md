# Dashboard Narrative Presets — Design

**Date:** 2026-06-02
**Status:** Approved (design phase). Ready for implementation plan.
**Scope:** All Dockview-based dashboard pages in `apps/dashboard/src/features/*`.
**Goal:** Replace today's layout-shape presets with **question-driven narrative presets** that combine widgets to tell a coherent story. Reduce default density on cluttered pages. Standardize the picker structure across all pages.

---

## 1. Problem

The dashboard ships with per-page Dockview layouts defined in `*.workspace.ts`. Each page exposes a list of `PRESETS` (named layouts) and a `defaultPreset` that loads on first visit. Several pages show too many widgets by default and feel cluttered:

| Page            | Default preset  | Panels shown / registered    |
| --------------- | --------------- | ---------------------------- |
| entity-detail   | `overview`      | **8 / 8** (everything shown) |
| account-detail  | `full-profile`  | 9 active / 18 registered     |
| campaign-detail | `investigation` | 10 active / 14 registered    |

Even where defaults are sensible, preset names (`overview`, `analyst`, `monitor`, `triage`) describe **layout shape** rather than **the question the layout answers**. Users have to learn what each preset means before they can pick one.

Goal: every preset is named for the question it answers, contains only the widgets needed to answer it, and combines those widgets into a coherent story.

## 2. Design rules

1. **Every narrative is a question.** If you can't write the question, the preset shouldn't exist.
2. **Every widget in a narrative earns its place** by helping answer the question. No filler.
3. **Widget cap per narrative depends on widget size** (see rule 6). Tabbed widgets count as separate widgets.
4. **Default narrative answers the most universal first-arrival question** — not the most thorough.
5. **Tabbed groups for related widgets** — two widgets share a tab group when they answer the same sub-question in different forms (chart + table of same data, or primary + drill-down companion).
6. **Density follows widget size.** Small widgets (gauges, donuts, KPI tiles, sparkline bars) may pack up to 6–9 per narrative in a grid. Medium widgets (heatmaps, scatter, mid-size charts) cap at 3–5. Large widgets (force-graphs, scrolling feeds, full tables) cap at 1–2 hero positions, with small-widget companions allowed in adjacent cells. A narrative may mix classes — count each widget against its own class cap.

## 3. Picker structure

Every page's `PanelCatalogDrawer` (⌘B) presets list follows the same structure:

```
NARRATIVES
  ⭐ <default narrative — first question>
     <narrative 2>
     <narrative 3>
     <narrative 4>
ADVANCED
     All Widgets
```

User-forked layouts live in `LayoutProfileSwitcher` (header) and are untouched by this design.

To support section headers in `PanelCatalogDrawer`, add an optional `group?: 'narrative' | 'advanced'` field to `LayoutPresetDefinition`. Absence defaults to `'narrative'` for backward compatibility.

Pages with fewer than 4 panels (entities-list with 2, investigations-list with 3) ship fewer narratives than the target shape — at minimum a default narrative plus an All Widgets entry for picker consistency.

## 4. Per-page narratives

**Notation key.** In the widget-list tables below, `widget-a▶widget-b` means _widget-b shares a tab group with widget-a_ (one panel position, two tabs). ASCII sketches show the same relationship as `┐ ─tabs─ ┘`. Hero positions are the largest cells; small/medium/large class is implicit from the widget itself.

### 4.1 home (10 panels)

| Narrative                                 | Widgets                                                           | Default  |
| ----------------------------------------- | ----------------------------------------------------------------- | -------- |
| What's the state of the threat landscape? | kpi-cards, risk-matrix, recent-alerts, insights, campaign-heatmap | ⭐       |
| Who are the worst actors right now?       | top-suspicious, risk-matrix, score-distribution, campaign-heatmap |          |
| Is the data pipeline healthy?             | kpi-cards, collector-health, throughput, recent-alerts            |          |
| Is my own feed safe?                      | personal-threat, recent-alerts, insights, score-distribution      |          |
| All Widgets                               | all 10                                                            | advanced |

**⭐ default layout:**

```
┌──────────────────────────────────────────────────────────┐
│ kpi-cards (4-tile strip)                                 │
├────────────────────────────┬────────────┬────────────────┤
│ risk-matrix                │ recent-    │ insights       │
│                            │  alerts    │                │
├────────────────────────────┴────────────┴────────────────┤
│ campaign-heatmap (7d × hour strip)                       │
└──────────────────────────────────────────────────────────┘
```

### 4.2 activity (10 panels)

| Narrative                         | Widgets                                                                                  | Default  |
| --------------------------------- | ---------------------------------------------------------------------------------------- | -------- |
| What's happening right now?       | activity-feed, threat-gauge, threat-levels, tactic-frequency, narrative-categories       | ⭐       |
| How are narratives evolving?      | narrative-timeline, narrative-categories▶tactic-heatmap, tactic-frequency, activity-feed |          |
| Where is the threat coming from?  | threat-map, threat-gauge, threat-levels, tactic-frequency                                |          |
| Is the analysis pipeline healthy? | pipeline-kanban, threat-gauge, activity-feed                                             |          |
| All Widgets                       | all 10                                                                                   | advanced |

**⭐ default layout:**

```
┌────────────────────────────┬─────────────┬───────────────┐
│                            │threat-gauge │threat-levels  │
│  activity-feed             ├─────────────┴───────────────┤
│  (LLM findings, hero)      │ tactic-frequency            │
│                            ├─────────────────────────────┤
│                            │ narrative-categories        │
└────────────────────────────┴─────────────────────────────┘
```

### 4.3 alerts (6 panels)

| Narrative                   | Widgets                                                                   | Default  |
| --------------------------- | ------------------------------------------------------------------------- | -------- |
| What needs my attention?    | alert-filters, alert-feed, alert-stats, alert-geographic                  | ⭐       |
| How are alerts trending?    | alert-timeline, alert-stats, alert-geographic, alert-response, alert-feed |          |
| How fast are we responding? | alert-response, alert-stats, alert-feed                                   |          |
| All Widgets                 | all 6                                                                     | advanced |

### 4.4 accounts (list, 4 panels)

| Narrative                     | Widgets                                                             | Default  |
| ----------------------------- | ------------------------------------------------------------------- | -------- |
| Browse accounts               | account-filters, account-table                                      | ⭐       |
| What's the risk distribution? | account-scatter-plot, score-heatmap, account-filters, account-table |          |
| All Widgets                   | all 4                                                               | advanced |

### 4.5 account-detail (18 panels) — currently messy

| Narrative                        | Widgets                                                                 | Default  |
| -------------------------------- | ----------------------------------------------------------------------- | -------- |
| Is this account a threat?        | threat-profile, score-card, posting-pattern▶behavior-fingerprint        | ⭐       |
| Who are they coordinating with?  | coordination-network, edge-list▶campaign-list, network-mini             |          |
| What are they amplifying?        | narrative-breakdown, tactic-usage, hashtag-cloud, observation-timeline  |          |
| How have they evolved over time? | score-history, engagement-chart, activity-calendar▶observation-timeline |          |
| All Widgets                      | all 18                                                                  | advanced |

_Demoted to All Widgets only:_ `entity-panel`, `demographic-profile`, `language-profile`, `risk-timeline` — useful but niche.

**⭐ default layout:**

```
┌─────────────────────────┬──────────────────────┐
│  threat-profile         │  score-card          │
├─────────────────────────┴──────────────────────┤
│  posting-pattern ┐                             │
│  ────────────── tabs                           │
│  behavior-fingerprint ┘                        │
└────────────────────────────────────────────────┘
```

### 4.6 campaigns (list, 6 panels)

| Narrative                      | Widgets                                                           | Default  |
| ------------------------------ | ----------------------------------------------------------------- | -------- |
| What campaigns exist?          | campaign-filters, campaign-list                                   | ⭐       |
| What's the campaign landscape? | campaign-bubbles, campaign-list, campaign-deep-analysis           |          |
| What tactics dominate?         | campaign-tactic-matrix▶campaign-coordination-radar, campaign-list |          |
| All Widgets                    | all 6                                                             | advanced |

### 4.7 campaign-detail (14 panels) — currently messy

| Narrative                   | Widgets                                                                 | Default  |
| --------------------------- | ----------------------------------------------------------------------- | -------- |
| What is this campaign?      | campaign-summary, campaign-threat, campaign-evidence▶campaign-network   | ⭐       |
| How serious is this?        | campaign-threat, campaign-confidence, campaign-tactics▶campaign-signals |          |
| Who is involved?            | campaign-network, campaign-evidence, campaign-related, campaign-overlap |          |
| What should we do about it? | campaign-workflow, campaign-ioc, campaign-summary, campaign-evidence    |          |
| All Widgets                 | all 14                                                                  | advanced |

_Demoted to All Widgets only:_ `campaign-timeline`, `campaign-evolution`, `campaign-notes`, `campaign-botscore`.

### 4.8 entities (list, 2 panels)

Only one narrative — page is too minimal for choices.

| Narrative       | Widgets                            | Default  |
| --------------- | ---------------------------------- | -------- |
| Browse entities | entity-table, entity-graph (60/40) | ⭐       |
| All Widgets     | same as default                    | advanced |

### 4.9 entity-detail (8 panels) — currently messy

| Narrative                         | Widgets                                                     | Default  |
| --------------------------------- | ----------------------------------------------------------- | -------- |
| What is this entity connected to? | entity-graph, entity-cooccurrences▶entity-type-distribution | ⭐       |
| Who is talking about this?        | entity-accounts, entity-platforms, entity-mentions          |          |
| How is this being framed?         | entity-sentiment, entity-tags, entity-cooccurrences         |          |
| All Widgets                       | all 8                                                       | advanced |

### 4.10 network (8 panels)

| Narrative                          | Widgets                                                  | Default  |
| ---------------------------------- | -------------------------------------------------------- | -------- |
| What's the network topology?       | network-graph, network-stats, network-legend             | ⭐       |
| Who are the most connected actors? | network-graph, network-top-edges▶network-neighborhood    |          |
| How are these accounts connected?  | network-graph, network-path-finder, network-neighborhood |          |
| How did the network evolve?        | network-graph, network-time-slider, network-stats        |          |
| All Widgets                        | all 8                                                    | advanced |

### 4.11 audit (4 panels)

| Narrative              | Widgets                                                | Default  |
| ---------------------- | ------------------------------------------------------ | -------- |
| What happened?         | audit-log, audit-timeline, audit-actions               | ⭐       |
| Who is most active?    | audit-actors, audit-log, audit-actions, audit-timeline |          |
| What actions dominate? | audit-actions, audit-timeline, audit-actors, audit-log |          |
| All Widgets            | all 4                                                  | advanced |

### 4.12 investigations (list, 3 panels)

| Narrative                              | Widgets                                   | Default  |
| -------------------------------------- | ----------------------------------------- | -------- |
| What investigations need my attention? | investigation-filters, investigation-list | ⭐       |
| What's the case backlog overview?      | investigation-stats, investigation-list   |          |
| All Widgets                            | all 3                                     | advanced |

### 4.13 investigation-detail (5 panels)

| Narrative                       | Widgets                                                              | Default  |
| ------------------------------- | -------------------------------------------------------------------- | -------- |
| What evidence have we gathered? | evidence-board, investigation-notes▶investigation-timeline           | ⭐       |
| What's the case overview?       | investigation-summary, investigation-timeline, investigation-actions |          |
| Write up the findings           | investigation-notes, evidence-board, investigation-summary           |          |
| All Widgets                     | all 5                                                                | advanced |

### 4.14 radar (8 panels)

| Narrative              | Widgets                                                                    | Default  |
| ---------------------- | -------------------------------------------------------------------------- | -------- |
| What's spiking?        | radar-summary, radar-trends, radar-alerts, radar-watchlists                | ⭐       |
| Is my network healthy? | radar-network-health, radar-summary, radar-scan-status, radar-quarantine   |          |
| What am I watching?    | radar-watchlists, radar-trends, radar-alerts                               |          |
| Scan status            | radar-scan-status, radar-summary, radar-network-health, radar-scan-history |          |
| All Widgets            | all 8                                                                      | advanced |

### 4.15 shield (11 panels, tier-gated)

Tier 2+ unlocks the "Configure and control" narrative and the `shield-filters`/`shield-notifications`/`shield-network` widgets.

| Narrative                        | Widgets                                                                                             | Default  | Tier |
| -------------------------------- | --------------------------------------------------------------------------------------------------- | -------- | ---- |
| Is Shield protecting me?         | shield-status, shield-health, shield-insights, shield-platforms, shield-timeline, shield-narratives | ⭐       | 1+   |
| What threats are coming through? | shield-threats, shield-accounts, shield-narratives, shield-platforms                                |          | 1+   |
| What's the data picture?         | shield-status, shield-timeline, shield-platforms, shield-health, shield-insights                    |          | 1+   |
| Configure and control            | shield-filters, shield-notifications, shield-network, shield-status                                 |          | 2+   |
| All Widgets                      | tier-scoped                                                                                         | advanced | 1+   |

Add `requiredTier?: number` field to `LayoutPresetDefinition`. If a Tier-1 user has a Tier-2 preset persisted, the workspace falls back to the default narrative.

### 4.16 workspace (universal page) — out of scope

The workspace page aggregates cross-page widgets and serves a different purpose (user memory / cross-page management). Its existing 5 presets are left untouched in this design.

## 5. Implementation

### 5.1 What changes per page

For each `*.workspace.ts` file (16 files):

1. Rewrite the `*_PRESETS` array — new keys, names (the question), descriptions (widget summary), icons (lucide name), and optional `group` field.
2. Rewrite the `build*Preset()` switch — new builder functions matching each narrative's grid sketch.
3. Change `defaultPreset` to the new "first-question" key.
4. Add an `'all-widgets'` preset as the final advanced escape hatch. Builder rule: split panels by widget size class, then lay out large widgets as a vertical stack on the left (each its own panel position), medium widgets in a 2-column grid in the centre, and small widgets in a 3-column grid on the right. No tabbed groups — every widget gets its own position so the user can rearrange freely.

Estimated diff: ~150–250 lines per file × 16 files ≈ 3000–3500 lines net.

### 5.2 Shared infra changes

In `apps/dashboard/src/shared/components/`:

- **`PanelCatalogDrawer.tsx`** — render presets grouped by the new `group` field with section headers (`NARRATIVES` / `ADVANCED`). Subtle divider between groups. Search filter still applies across all groups.
- **`DockviewWorkspace.tsx`** (`WorkspaceConfig` type) — no change required; `presets: LayoutPresetDefinition[]` already supports the richer entries.
- **`PanelCatalogDrawer.tsx`** type — extend `LayoutPresetDefinition` with `group?: 'narrative' | 'advanced'` and `requiredTier?: number`. Extend `PanelDefinition` with `size: 'small' | 'medium' | 'large'` (required) so the All Widgets builder and density rules can be enforced programmatically.

### 5.3 Icon migration (lucide-react)

Today's `*_PANELS` and `*_PRESETS` arrays store **Heroicon SVG path strings** in the `icon` field. Migrate to lucide icon names (memory rule: always use lucide-react in dashboard UI).

- Change the `icon` field semantics in `PanelDefinition` and `LayoutPresetDefinition` from "SVG path string" to "lucide icon name string" (e.g. `'shield-alert'`).
- Update the icon renderer in `PanelCatalogDrawer.tsx` to render `<LucideIcon name={icon} />` (deep-import per-icon to keep tree-shaking intact).
- Migrate all panel + preset icon fields across all 16 workspace files.

### 5.4 What does NOT change

- **`useLayoutProfiles` hook** — no schema change. User-saved layouts store full Dockview JSON, not preset keys, so renaming presets doesn't break saved views.
- **`LayoutProfileSwitcher`** — unchanged.
- **`localStorage` cache** (`dissipate:dockview_layout:${pageId}`) — existing `extractPanelIds`/orphan-strip logic at `DockviewWorkspace.tsx:78` handles widgets that no longer appear in the new defaults. Stale cached layouts auto-clean on load.
- **Backend `layout_profiles` table seed** — no `defaults` seeded today; nothing to migrate.

### 5.5 Rollout

Single PR, no feature flag — changes are file-internal and reversible.

Commit order within the PR:

1. Shared infra: add `group` + `requiredTier` to `LayoutPresetDefinition`; update `PanelCatalogDrawer` to render section headers and lucide icons.
2. Three messy offenders: `entity-detail`, `account-detail`, `campaign-detail`.
3. `investigation-detail`.
4. High-traffic pages: `home`, `activity`, `alerts`, `shield`, `radar`.
5. Lower-impact pages: `accounts`, `campaigns`, `entities`, `audit`, `network`, `investigations-list`.

Each commit is independently revertable. Split into stacked PRs if reviewer load is too high.

### 5.6 Risks and mitigations

| Risk                                                         | Mitigation                                                                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| User relied on today's preset and sees an unfamiliar default | Their saved profile (via `LayoutProfileSwitcher`) is preserved; only the shipped preset list changes.            |
| Tabbed group sizing — small widgets stretched by tab parent  | Test each narrative manually in dev; add min-height to small-widget tab groups where needed.                     |
| Tier-2 preset persisted by user later loses Tier-2 access    | New `requiredTier` field on preset; `useLayoutProfiles` falls back to default narrative if tier is insufficient. |
| Lucide bundle size on dashboard pages                        | Use per-icon deep imports (`lucide-react/icons/shield-alert`) — already tree-shaken.                             |
| `PanelCatalogDrawer` becomes long with grouped sections      | Section dividers + existing search filter handle scale.                                                          |

### 5.7 Out of scope

- Workspace (universal) page narratives — deferred.
- Backend-seeded per-tenant narrative sets — deferred.
- Persona-based onboarding (suggesting narratives by user role) — deferred.

## 6. Acceptance

This design is complete when, for every page in section 4:

1. The `*.workspace.ts` file exports a `PRESETS` array containing exactly the listed narratives (plus the All Widgets advanced preset).
2. `defaultPreset` matches the ⭐ default narrative.
3. `buildPreset()` lays out the widgets in the documented grid shape (with tab groups where indicated).
4. The `PanelCatalogDrawer` renders the presets under "NARRATIVES" / "ADVANCED" section headers.
5. All `icon` fields use lucide names.
6. The Shield page narratives respect tier gating via `requiredTier`.
