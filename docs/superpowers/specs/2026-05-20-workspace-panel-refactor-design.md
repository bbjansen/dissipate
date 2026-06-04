# Workspace & Panel System Refactor

**Date:** 2026-05-20
**Status:** Approved
**Scope:** Full refactor of the dashboard workspace, panel, and data layer architecture

---

## Problem Statement

The dashboard's dockview-based workspace system suffers from five structural issues:

1. **Campaign grid resets** — saved layouts referencing removed/renamed panels silently fail, falling through to the default preset. No validation or graceful degradation.
2. **Dual panel registries** — every panel is wired twice: once in the page's `panelComponents` map (full-featured) and again in `WorkspacePanelWrappers.tsx` (760-line simplified duplicate). Changes in one don't propagate.
3. **Inconsistent loading/empty/error states** — custom skeletons, inline spinners, shared `LoadingSkeleton`, and elaborate animated empty states are used interchangeably with no standard.
4. **No shared table implementation** — `AccountTable`, `EntityTable`, and the inline audit log table each implement sticky headers, sort, pagination, and flex layout independently. Layout fixes must be applied to each table individually.
5. **Inconsistent page structure** — some pages have filter context providers (accounts, entities), some don't (campaigns). Some wrap in Suspense, some don't. Lazy loading uses manual `useEffect` + dynamic import on some pages and `next/dynamic` on others.

## Goals

- Single source of truth for every panel component
- Panels work on dedicated pages (with coordinated filters) AND on the universal workspace (with sensible defaults) from the same code
- Standard loading/empty/error handling enforced by the panel shell
- One declarative table component replaces all custom table implementations
- Every list page follows the same structural pattern
- Layout persistence is resilient to panel changes (graceful degradation, not silent reset)

## Non-Goals

- Replacing dockview with a different panel framework
- Changing the preset/builder system (already clean)
- Modifying the API layer, socket system, auth, or theme system
- Redesigning the PanelCatalogDrawer or LayoutProfileSwitcher

---

## Architecture

### Three-Layer Panel Architecture

```
Layer 3: Panel Registry (single map of panel ID -> component)
Layer 2: Data Hooks (context-aware with fallback to direct API)
Layer 1: Presentational Components (pure props, no data fetching)
```

**Layer 1 — Presentational components** accept data and callbacks as props. They render UI. They know nothing about where data comes from. Examples: `DataTable`, chart components, filter forms.

**Layer 2 — Smart data hooks** check if a feature context exists (e.g., `AccountFilterContext`) and use its coordinated state. If no context is present (universal workspace), they fall back to direct API calls with sensible defaults. One hook per panel.

**Layer 3 — Single panel registry** maps panel IDs to panel components. Each panel component composes a smart hook with `PanelShell` and a presentational component. No duplication between pages and workspace.

---

## Shared Primitives

### PanelShell

Replaces the current padding-only `PanelShell`. Becomes the enforcement point for the panel contract.

**Interface:**

```tsx
interface PanelDataState<T> {
  data: T | undefined;
  isLoading: boolean;
  isEmpty: boolean;
  isError: boolean;
  error?: Error;
  retry?: () => void;
}

interface PanelShellProps<T> {
  state: PanelDataState<T>;
  children: (data: T) => ReactNode;
  loadingFallback?: ReactNode; // override for custom loading UI
  emptyFallback?: ReactNode; // override for custom empty state
  errorFallback?: ReactNode; // override for custom error UI
  emptyMessage?: string; // simple text override for empty state
  className?: string;
}
```

**State evaluation order:** `isLoading` > `isError` > `isEmpty` > render children.

**Behavior:**

- `isLoading` renders `LoadingSkeleton` (configurable shape)
- `isError` renders standard error card with retry button (calls `state.retry` if provided)
- `isEmpty` renders standard empty state with configurable message and optional action
- Otherwise renders children with guaranteed non-null data

**`isEmpty` derivation:** Smart hooks set `isEmpty` based on data shape — `true` when data is an empty array or nullish after loading completes. This keeps the derivation in the hook (which knows the data shape) rather than in PanelShell (which is generic).

**Layout:** `flex h-full w-full flex-col overflow-auto p-2` baked in. Every panel fills its dockview container correctly without individual fixes.

### DataTable

Declarative column-config table replacing all custom table implementations.

**Interface:**

```tsx
interface ColumnDef<T> {
  key: string;
  header: string;
  sortable?: boolean;
  render: (row: T) => ReactNode;
  width?: string;
  align?: 'left' | 'center' | 'right';
}

interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  sort?: string;
  order?: 'asc' | 'desc';
  onSortChange?: (field: string) => void;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
}
```

**Built-in:** Sticky thead (`sticky top-0 z-10`), flex-fill layout (`flex h-full flex-col` + `flex-1 min-h-0 overflow-auto`), pagination component, sort direction indicators, row hover/click styling.

**Cell helpers:** Existing `TdScore`, `TdBadge` remain usable as render functions within column definitions.

### WorkspaceLoadingFallback

Single shared loading component replacing 6+ identical spinner implementations across pages. Used as the `loading` prop for `next/dynamic` and as Suspense fallbacks.

### useOptionalContext

Utility hook that calls `useContext` and returns `null` instead of throwing when no provider exists. Enables the context-aware fallback pattern in smart hooks.

```tsx
function useOptionalContext<T>(context: Context<T | null>): T | null;
```

---

## Data Hook Layer

### Standard Hook Return Shape

Every data hook returns `PanelDataState<T>`, which maps directly to React Query's return shape:

```tsx
interface PanelData<T> {
  data: T | undefined;
  isLoading: boolean;
  isError: boolean;
  error?: Error;
  retry: () => void;
}
```

### Base Hooks

Already exist in `features/*/hooks/`. Accept query params, return React Query results. No changes needed beyond ensuring they conform to the `PanelData` shape.

### Filter Context Factory

Standardized filter context pattern for all list pages via a factory function:

```tsx
interface ListFilterContext<TFilters, TRow> {
  filters: TFilters;
  setFilter: <K extends keyof TFilters>(key: K, value: TFilters[K]) => void;
  resetFilters: () => void;
  data: TRow[];
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
  page: number;
  totalPages: number;
  setPage: (p: number) => void;
  sort: string;
  order: 'asc' | 'desc';
  setSort: (field: string) => void;
}

const { Provider, useFilters } = createFilterContext<CampaignFilters, Campaign>({
  defaultFilters: { status: 'all', platform: 'all', minScore: 0 },
  defaultSort: 'last_activity_at',
  fetcher: (params) => apiClient<PaginatedResponse<Campaign>>('/campaigns', { params }),
});
```

**Pages that get this:** Campaigns (new), Accounts (migrate), Entities (migrate), Alerts (migrate), Investigations (migrate), Audit (migrate), Network (migrate).

### Smart Panel Hooks

One per panel. Check for feature context, fall back to direct API with defaults:

```tsx
function useAccountTableData(): PanelData<AccountTableProps> {
  const ctx = useOptionalContext(AccountFilterContext)

  if (ctx) {
    return {
      data: { accounts: ctx.data, page: ctx.page, totalPages: ctx.totalPages, ... },
      isLoading: ctx.isLoading,
      isError: ctx.isError,
      retry: ctx.retry,
    }
  }

  const query = useAccounts({ page: 1, limit: 25, sort: 'last_seen_at', order: 'desc' })
  return {
    data: query.data ? { accounts: query.data.data, page: 1, totalPages: 1, ... } : undefined,
    isLoading: query.isLoading,
    isError: query.isError,
    retry: query.refetch,
  }
}
```

---

## Single Panel Registry

### File Structure

```
features/
  accounts/
    panels/
      AccountTablePanel.tsx
      AccountScatterPlotPanel.tsx
      ScoreHeatmapPanel.tsx
      AccountFiltersPanel.tsx
      index.ts                   # exports components + metadata
    accounts.workspace.ts        # presets, builders (unchanged)
    accounts.panels.ts           # panel metadata (id, title, description, category, icon)
  campaigns/
    panels/
      ...same pattern
  ...each feature

shared/
  workspace/
    panel-registry.ts            # aggregates all feature panel exports
```

### Feature Panel Index

Each feature exports its panel components and metadata:

```tsx
// features/accounts/panels/index.ts
export const accountPanelComponents = {
  'account-table': AccountTablePanel,
  'account-scatter-plot': AccountScatterPlotPanel,
  'score-heatmap': ScoreHeatmapPanel,
  'account-filters': AccountFiltersPanel,
};
```

### Central Registry

Aggregates all feature panels for the universal workspace:

```tsx
// shared/workspace/panel-registry.ts
export const allPanelComponents = {
  ...accountPanelComponents,
  ...campaignPanelComponents,
  ...entityPanelComponents,
  // ...all features
};
```

### Panel Component Contract

Every panel is a simple composition of smart hook + PanelShell + presentational component:

```tsx
export function AccountTablePanel() {
  const data = useAccountTableData()
  return (
    <PanelShell state={data}>
      {({ accounts, page, totalPages, sort, order, onSortChange, onPageChange }) => (
        <DataTable columns={ACCOUNT_COLUMNS} data={accounts} sort={sort} ... />
      )}
    </PanelShell>
  )
}
```

Panels do not receive or use `IDockviewPanelProps`. The registry wraps them at registration time if dockview requires it.

### Dedicated Pages

Import only their feature's panels:

```tsx
const config: WorkspaceConfig = {
  pageId: 'accounts',
  components: accountPanelComponents,
  panels: ACCOUNTS_PANELS,
  ...
}
```

### Universal Workspace Page

Imports the full aggregated registry:

```tsx
import { allPanelComponents } from '@/shared/workspace/panel-registry';
```

### Deletion

`WorkspacePanelWrappers.tsx` (760 lines) is deleted entirely once all features have their panels in the new `panels/` directories.

---

## DockviewWorkspace Improvements

### Layout Validation

Before restoring a saved layout, validate that every panel in the layout data has a matching component in the current components map:

```tsx
function validateLayout(layout: object, components: Record<string, unknown>): boolean {
  const panelIds = extractPanelIds(layout);
  return panelIds.every((id) => id in components);
}
```

When validation fails:

1. Log a warning with orphaned panel IDs
2. Strip orphaned panels from layout data
3. Restore the cleaned layout (preserving the user's arrangement)
4. Only fall through to default preset if the cleaned layout is completely empty

This changes the behavior from "one renamed panel nukes the entire layout" to "one renamed panel removes that tab."

### Config Stability

Pull `stats`, `actions`, and `banner` out of `WorkspaceConfig` into direct props on `DockviewWorkspace`:

```tsx
interface WorkspaceConfig {
  pageId: string;
  title: string;
  subtitle?: string;
  components: Record<string, React.FC>;
  panels: PanelDefinition[];
  presets: LayoutPresetDefinition[];
  buildPreset: (api: DockviewApi, presetKey: string) => void;
  defaultPreset: string;
  backHref?: string;
}

interface DockviewWorkspaceProps {
  config: WorkspaceConfig; // stable, module-level
  stats?: ReactNode; // reactive, re-renders fine
  actions?: ReactNode; // reactive
  banner?: ReactNode; // reactive (detail pages)
}
```

This allows `config` to be a module-level constant while reactive elements are passed as normal React props.

### Lazy Loading

All manual `useEffect` + dynamic import patterns replaced with `next/dynamic`:

```tsx
const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then((m) => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> }
);
```

This is the standard Next.js 14 approach for client-only components per framework documentation.

---

## Standardized Page Structure

### List Pages

Every list page follows this exact structure:

**Route file** (`app/*/page.tsx`) — thin, no business logic:

```tsx
export default function AccountsPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <AccountFilterProvider>
        <AccountsPageInner />
      </AccountFilterProvider>
    </Suspense>
  );
}
```

**Feature page file** (`features/*/feature.page.tsx`) — owns workspace config:

```tsx
const DockviewWorkspace = dynamic(...)

const config: WorkspaceConfig = {
  pageId: 'accounts',
  title: 'Account Explorer',
  components: accountPanelComponents,
  panels: ACCOUNTS_PANELS,
  presets: ACCOUNTS_PRESETS,
  buildPreset: buildAccountsPreset,
  defaultPreset: 'explorer',
}

export function AccountsPageInner() {
  return (
    <DockviewWorkspace
      config={config}
      stats={<AccountStatsBadges />}
      actions={<AccountActionButtons />}
    />
  )
}
```

**Every list page wraps in Suspense + FilterProvider.** No exceptions.

### Detail Pages

Same structure with entity context provider:

```tsx
export default function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <CampaignDetailProvider campaignId={id}>
        <CampaignDetailPageInner campaignId={id} />
      </CampaignDetailProvider>
    </Suspense>
  );
}
```

Config uses dynamic `pageId: \`campaign-${id}\``for per-entity layout persistence, plus`backHref: '/campaigns'`.

---

## Migration Plan

### Strategy: Bottom-Up Refactor

Build shared primitives first, migrate pages one at a time. Each migration is independently shippable. Old and new patterns coexist during migration.

### Phase 1 — Shared Primitives

1. `useOptionalContext` utility
2. `createFilterContext` factory
3. New `PanelShell` with automatic loading/empty/error states
4. Declarative `DataTable` with column config, sticky headers, sort, pagination
5. `WorkspaceLoadingFallback` shared component
6. Layout validation in `DockviewWorkspace` (fixes the reset bug)
7. Pull `stats`/`actions`/`banner` out of `WorkspaceConfig` into direct props

### Phase 2 — Campaigns (reference implementation)

1. `CampaignFilterProvider` using `createFilterContext`
2. Campaign panel components in `features/campaigns/panels/` using smart hooks
3. Campaign list page migrated to standard structure
4. Campaign detail page migrated
5. Verify layout persistence works (no more resets)

### Phase 3 — Remaining List Pages

One at a time, each independently shippable:

1. Accounts
2. Entities
3. Alerts
4. Investigations
5. Audit
6. Network
7. Home (no filter context, just panel migration)
8. Activity (same as home)

### Phase 4 — Detail Pages

1. Account detail
2. Entity detail
3. Investigation detail

### Phase 5 — Cleanup

1. Delete `WorkspacePanelWrappers.tsx`
2. Migrate universal workspace page to `allPanelComponents` from central registry
3. Delete old per-page `panelComponents` maps
4. Delete orphaned loading/empty/error components replaced by `PanelShell`
5. Remove all manual `useEffect` dynamic imports

---

## What Stays Unchanged

- Workspace config files (`*.workspace.ts`) — presets and builders are already clean
- `PanelCatalogDrawer.tsx` — works as-is
- `LayoutProfileSwitcher.tsx` and `useLayoutProfiles` hook — works as-is
- All feature-specific components (charts, graphs, visualizations) — only their panel wrappers change
- API client (`shared/api/`), socket system, auth, theme — untouched
- Keyboard shortcuts (Cmd+B, Cmd+K) — unchanged
- Dockview theme CSS — unchanged

## Risk Mitigation

- Each phase is a separate branch/PR
- Each migrated page can be tested in isolation
- Old and new patterns coexist during migration
- Universal workspace page migrated last (Phase 5) since it depends on all features
- Layout validation fix (Phase 1) provides immediate relief for the reset bug before full migration
