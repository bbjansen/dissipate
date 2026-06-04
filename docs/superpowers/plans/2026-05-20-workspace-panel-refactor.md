# Workspace & Panel System Refactor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor the dashboard workspace system into a three-layer architecture (presentational → smart hooks → single registry) with standardized loading/error/empty states, a declarative table, and unified page structure.

**Architecture:** Pure presentational components at the bottom, smart data hooks that detect optional filter contexts in the middle, and a single panel registry at the top. Each feature registers panels in `features/*/panels/` which are aggregated into a central registry. `WorkspacePanelWrappers.tsx` (760 lines) is deleted.

**Tech Stack:** Next.js 14, React 18, dockview-react, React Query, TypeScript, Tailwind CSS, `next/dynamic` for lazy loading.

**Spec:** `docs/superpowers/specs/2026-05-20-workspace-panel-refactor-design.md`

---

## File Structure Overview

```
apps/dashboard/src/
  shared/
    hooks/
      useOptionalContext.ts                    # NEW — context-aware fallback utility
    components/
      DockviewWorkspace.tsx                    # MODIFY — layout validation, props change
      DataTable.tsx                            # REWRITE — declarative column-config
      PanelShell.tsx                           # NEW — replaces old PanelShell export
      WorkspaceLoadingFallback.tsx             # NEW — shared loading for workspace
    workspace/
      panel-registry.ts                       # NEW — central aggregator
      createFilterContext.ts                  # NEW — filter context factory
  features/
    campaigns/
      panels/                                 # NEW directory
        CampaignListPanel.tsx                 # NEW
        CampaignFiltersPanel.tsx              # NEW
        CampaignBubblesPanel.tsx              # NEW
        CampaignTacticMatrixPanel.tsx         # NEW
        CampaignCoordinationRadarPanel.tsx    # NEW
        index.ts                             # NEW
      hooks/
        useCampaignListData.ts               # NEW — smart hook
        useCampaignBubblesData.ts            # NEW — smart hook
      CampaignFilterContext.tsx              # NEW — using factory
      campaigns.page.tsx                     # NEW — feature page component
    accounts/
      panels/                                # NEW directory (Phase 3)
        ...
      AccountFilterContext.tsx               # REWRITE — using factory
      accounts.page.tsx                      # NEW — feature page component
    entities/
      panels/                                # NEW directory (Phase 3)
        ...
      EntityFilterContext.tsx                # REWRITE — using factory
      entities.page.tsx                     # NEW — feature page component
    [... same pattern for alerts, investigations, audit, network, home, activity]
    workspace/
      WorkspacePanelWrappers.tsx            # DELETE (Phase 5)
  app/
    campaigns/page.tsx                      # REWRITE — thin route file
    accounts/page.tsx                       # REWRITE — thin route file
    [... all page.tsx files become thin]
```

---

## Phase 1: Shared Primitives

### Task 1: useOptionalContext utility

**Files:**

- Create: `apps/dashboard/src/shared/hooks/useOptionalContext.ts`

- [ ] **Step 1: Create the utility**

```typescript
// apps/dashboard/src/shared/hooks/useOptionalContext.ts
'use client'

import { useContext, type Context } from 'react'

/**
 * Like useContext but returns null instead of throwing when no provider exists.
 * Enables the context-aware fallback pattern in smart panel hooks.
 *
 * Usage:
 *   const ctx = useOptionalContext(MyContext)
 *   if (ctx) { /* use coordinated state */ }
 *   else { /* fallback to direct API */ }
 *
 * IMPORTANT: The context must use `null` as its default value for this to work.
 * e.g., createContext<MyContextValue | null>(null)
 */
export function useOptionalContext<T>(context: Context<T | null>): T | null {
  return useContext(context)
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/shared/hooks/useOptionalContext.ts
git commit -m "feat(dashboard): add useOptionalContext utility hook"
```

---

### Task 2: WorkspaceLoadingFallback component

**Files:**

- Create: `apps/dashboard/src/shared/components/WorkspaceLoadingFallback.tsx`

- [ ] **Step 1: Create the component**

```tsx
// apps/dashboard/src/shared/components/WorkspaceLoadingFallback.tsx
export function WorkspaceLoadingFallback() {
  return (
    <div className="flex h-screen items-center justify-center bg-surface">
      <div className="flex items-center gap-3 text-xs text-content-muted">
        <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
        Loading workspace...
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/shared/components/WorkspaceLoadingFallback.tsx
git commit -m "feat(dashboard): add WorkspaceLoadingFallback shared component"
```

---

### Task 3: New PanelShell with automatic states

**Files:**

- Create: `apps/dashboard/src/shared/components/PanelShell.tsx`
- Modify: `apps/dashboard/src/shared/components/DockviewWorkspace.tsx` (remove old PanelShell export, re-export from new file)

- [ ] **Step 1: Create the new PanelShell**

```tsx
// apps/dashboard/src/shared/components/PanelShell.tsx
'use client';

import type { ReactNode } from 'react';
import { LoadingSkeleton } from './LoadingSkeleton';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PanelDataState<T> {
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
  loadingFallback?: ReactNode;
  emptyFallback?: ReactNode;
  errorFallback?: ReactNode;
  emptyMessage?: string;
  className?: string;
}

// ---------------------------------------------------------------------------
// Default states
// ---------------------------------------------------------------------------

function DefaultError({ error, retry }: { error?: Error; retry?: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="rounded-full bg-red-500/10 p-3">
        <svg
          className="h-6 w-6 text-red-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
          />
        </svg>
      </div>
      <p className="text-xs font-medium text-content">Something went wrong</p>
      {error?.message && <p className="max-w-xs text-[10px] text-content-muted">{error.message}</p>}
      {retry && (
        <button
          onClick={retry}
          className="rounded-md border border-border px-3 py-1.5 text-xs text-content transition-colors hover:border-gray-600 hover:text-white"
        >
          Retry
        </button>
      )}
    </div>
  );
}

function DefaultEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
      <svg
        className="h-6 w-6 text-content-muted"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
        />
      </svg>
      <p className="text-xs text-content-muted">{message}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// PanelShell
// ---------------------------------------------------------------------------

export function PanelShell<T>({
  state,
  children,
  loadingFallback,
  emptyFallback,
  errorFallback,
  emptyMessage = 'No data available',
  className,
}: PanelShellProps<T>) {
  const wrapperClass = `flex h-full w-full flex-col overflow-auto p-2 ${className ?? ''}`;

  // Evaluation order: loading > error > empty > render
  if (state.isLoading) {
    return (
      <div className={wrapperClass}>
        {loadingFallback ?? <LoadingSkeleton count={4} className="h-12" />}
      </div>
    );
  }

  if (state.isError) {
    return (
      <div className={wrapperClass}>
        {errorFallback ?? <DefaultError error={state.error} retry={state.retry} />}
      </div>
    );
  }

  if (state.isEmpty) {
    return (
      <div className={wrapperClass}>{emptyFallback ?? <DefaultEmpty message={emptyMessage} />}</div>
    );
  }

  return <div className={wrapperClass}>{children(state.data as T)}</div>;
}

// ---------------------------------------------------------------------------
// Legacy PanelShell (simple wrapper, no state management)
// Keep for panels that manage their own loading/error internally.
// Gradually migrate away from this.
// ---------------------------------------------------------------------------

export function PanelShellBasic({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex h-full w-full flex-col overflow-auto p-2 ${className ?? ''}`}>
      {children}
    </div>
  );
}
```

- [ ] **Step 2: Update DockviewWorkspace.tsx to re-export from new file**

In `apps/dashboard/src/shared/components/DockviewWorkspace.tsx`, replace the existing `PanelShell` function (lines 54-60) with a re-export:

```tsx
// Replace the PanelShell function definition with:
export { PanelShellBasic as PanelShell } from './PanelShell';
export { PanelShell as PanelShellV2 } from './PanelShell';
export type { PanelDataState } from './PanelShell';
```

This keeps backward compatibility — existing panels importing `PanelShell` from DockviewWorkspace still work. New panels import from `./PanelShell` directly.

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/shared/components/PanelShell.tsx apps/dashboard/src/shared/components/DockviewWorkspace.tsx
git commit -m "feat(dashboard): add PanelShell with automatic loading/error/empty states"
```

---

### Task 4: Declarative DataTable

**Files:**

- Modify: `apps/dashboard/src/shared/components/DataTable.tsx` (rewrite)

- [ ] **Step 1: Read the existing DataTable.tsx to preserve the score styling logic**

The existing file exports composition primitives (`Table`, `Thead`, `Th`, etc.) and score utilities. The rewrite adds a declarative layer on top while keeping the existing exports for backward compatibility during migration.

- [ ] **Step 2: Rewrite DataTable.tsx**

```tsx
// apps/dashboard/src/shared/components/DataTable.tsx
'use client';

import { type ReactNode } from 'react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ColumnDef<T> {
  key: string;
  header: string;
  sortable?: boolean;
  render: (row: T, index: number) => ReactNode;
  width?: string; // tailwind width class e.g. 'w-32'
  align?: 'left' | 'center' | 'right';
}

export interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  keyExtractor: (row: T, index: number) => string;
  sort?: string;
  order?: 'asc' | 'desc';
  onSortChange?: (field: string) => void;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
}

// ---------------------------------------------------------------------------
// Score helpers (preserved from original)
// ---------------------------------------------------------------------------

export const SCORE_COLORS = [
  { threshold: 0.8, bg: 'bg-red-500', text: 'text-red-400' },
  { threshold: 0.6, bg: 'bg-orange-500', text: 'text-orange-400' },
  { threshold: 0.4, bg: 'bg-amber-500', text: 'text-amber-400' },
  { threshold: 0, bg: 'bg-cyan-500', text: 'text-cyan-400' },
];

export function scoreStyle(value: number) {
  const entry =
    SCORE_COLORS.find((c) => value >= c.threshold) ?? SCORE_COLORS[SCORE_COLORS.length - 1];
  return entry;
}

// ---------------------------------------------------------------------------
// Cell render helpers (usable in column render functions)
// ---------------------------------------------------------------------------

export function CellScore({ value }: { value: number }) {
  const style = scoreStyle(value);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-800">
        <div
          className={`h-full rounded-full ${style.bg}`}
          style={{ width: `${Math.round(value * 100)}%` }}
        />
      </div>
      <span className={`font-mono text-xs tabular-nums ${style.text}`}>
        {(value * 100).toFixed(0)}
      </span>
    </div>
  );
}

export function CellBadge({
  children,
  color = 'bg-gray-700 text-content-secondary',
}: {
  children: ReactNode;
  color?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${color}`}
    >
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Sort indicator
// ---------------------------------------------------------------------------

function SortIcon({ active, order }: { active: boolean; order?: 'asc' | 'desc' }) {
  if (!active) {
    return (
      <svg
        className="ml-1 inline h-3 w-3 text-content-muted/40"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M8.25 15L12 18.75 15.75 15m-7.5-6L12 5.25 15.75 9"
        />
      </svg>
    );
  }
  return order === 'asc' ? (
    <svg
      className="ml-1 inline h-3 w-3 text-accent"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
    </svg>
  ) : (
    <svg
      className="ml-1 inline h-3 w-3 text-accent"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;

  const pages: (number | '...')[] = [];
  const maxVisible = 7;

  if (totalPages <= maxVisible) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push('...');
    const start = Math.max(2, page - 1);
    const end = Math.min(totalPages - 1, page + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (page < totalPages - 2) pages.push('...');
    pages.push(totalPages);
  }

  return (
    <div className="flex items-center justify-center gap-1 px-4 py-3 border-t border-border">
      <button
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className="rounded px-2 py-1 text-xs text-content-muted transition-colors hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed"
      >
        Prev
      </button>
      {pages.map((p, i) =>
        p === '...' ? (
          <span key={`ellipsis-${i}`} className="px-1 text-xs text-content-muted">
            ...
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onChange(p)}
            className={`min-w-[28px] rounded px-2 py-1 text-xs font-mono tabular-nums transition-colors ${
              p === page
                ? 'bg-accent/15 text-accent font-semibold'
                : 'text-content-muted hover:bg-white/[0.06]'
            }`}
          >
            {p}
          </button>
        )
      )}
      <button
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        className="rounded px-2 py-1 text-xs text-content-muted transition-colors hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed"
      >
        Next
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// DataTable (declarative)
// ---------------------------------------------------------------------------

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  sort,
  order,
  onSortChange,
  page,
  totalPages,
  onPageChange,
  onRowClick,
}: DataTableProps<T>) {
  const alignClass = (align?: string) => {
    switch (align) {
      case 'center':
        return 'text-center';
      case 'right':
        return 'text-right';
      default:
        return 'text-left';
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-surface-card text-xs uppercase tracking-wider text-content-muted sticky top-0 z-10">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 font-medium ${col.width ?? ''} ${alignClass(col.align)} ${
                    col.sortable ? 'cursor-pointer select-none hover:text-content-secondary' : ''
                  }`}
                  onClick={col.sortable && onSortChange ? () => onSortChange(col.key) : undefined}
                >
                  {col.header}
                  {col.sortable && (
                    <SortIcon
                      active={sort === col.key}
                      order={sort === col.key ? order : undefined}
                    />
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {data.map((row, i) => (
              <tr
                key={keyExtractor(row, i)}
                className={`transition-colors hover:bg-white/[0.03] ${onRowClick ? 'cursor-pointer' : ''}`}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((col) => (
                  <td key={col.key} className={`px-4 py-2.5 ${alignClass(col.align)}`}>
                    {col.render(row, i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {page != null && totalPages != null && onPageChange && (
        <Pagination page={page} totalPages={totalPages} onChange={onPageChange} />
      )}
    </div>
  );
}
```

- [ ] **Step 3: Verify no TypeScript errors**

Run: `cd apps/dashboard && npx tsc --noEmit --project tsconfig.json 2>&1 | head -30`

The rewrite preserves exports (`Pagination`, `SCORE_COLORS`, `scoreStyle`) used elsewhere. Old primitives (`Table`, `Thead`, etc.) are removed — any remaining usages will show as TS errors and get fixed during page migration.

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/shared/components/DataTable.tsx
git commit -m "feat(dashboard): rewrite DataTable as declarative column-config component"
```

---

### Task 5: createFilterContext factory

**Files:**

- Create: `apps/dashboard/src/shared/workspace/createFilterContext.ts`

- [ ] **Step 1: Create the factory**

```tsx
// apps/dashboard/src/shared/workspace/createFilterContext.ts
'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number };
}

export interface FilterContextValue<TFilters extends Record<string, unknown>, TRow> {
  // Filter state
  filters: TFilters;
  setFilter: <K extends keyof TFilters>(key: K, value: TFilters[K]) => void;
  resetFilters: () => void;

  // Data
  data: TRow[];
  isLoading: boolean;
  isError: boolean;
  error: Error | undefined;
  retry: () => void;

  // Pagination
  page: number;
  totalPages: number;
  totalItems: number;
  setPage: (p: number) => void;

  // Sort
  sort: string;
  order: 'asc' | 'desc';
  setSort: (field: string) => void;
  setOrder: (order: 'asc' | 'desc') => void;
  handleSortChange: (field: string) => void;
}

export interface CreateFilterContextOptions<TFilters extends Record<string, unknown>, TRow> {
  /** Unique key for React Query caching */
  queryKey: string;
  /** Default filter values */
  defaultFilters: TFilters;
  /** Default sort field */
  defaultSort: string;
  /** Default sort order */
  defaultOrder?: 'asc' | 'desc';
  /** Items per page */
  pageSize?: number;
  /** API fetcher — receives resolved params, returns paginated response */
  fetcher: (params: {
    filters: TFilters;
    sort: string;
    order: 'asc' | 'desc';
    page: number;
    limit: number;
  }) => Promise<PaginatedResponse<TRow>>;
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export function createFilterContext<TFilters extends Record<string, unknown>, TRow>(
  options: CreateFilterContextOptions<TFilters, TRow>
) {
  type CtxValue = FilterContextValue<TFilters, TRow>;

  const Context = createContext<CtxValue | null>(null);

  function Provider({ children }: { children: ReactNode }) {
    const [filters, setFilters] = useState<TFilters>(options.defaultFilters);
    const [sort, setSort] = useState(options.defaultSort);
    const [order, setOrder] = useState<'asc' | 'desc'>(options.defaultOrder ?? 'desc');
    const [page, setPage] = useState(1);

    const limit = options.pageSize ?? 25;

    const queryKey = useMemo(
      () => [options.queryKey, { filters, sort, order, page, limit }],
      [filters, sort, order, page]
    );

    const {
      data: response,
      isLoading,
      isError,
      error,
      refetch,
    } = useQuery({
      queryKey,
      queryFn: () => options.fetcher({ filters, sort, order, page, limit }),
    });

    const setFilter = useCallback(<K extends keyof TFilters>(key: K, value: TFilters[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
      setPage(1); // reset pagination on filter change
    }, []);

    const resetFilters = useCallback(() => {
      setFilters(options.defaultFilters);
      setSort(options.defaultSort);
      setOrder(options.defaultOrder ?? 'desc');
      setPage(1);
    }, []);

    const handleSortChange = useCallback(
      (field: string) => {
        if (field === sort) {
          setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
          setSort(field);
          setOrder('desc');
        }
        setPage(1);
      },
      [sort]
    );

    const value: CtxValue = useMemo(
      () => ({
        filters,
        setFilter,
        resetFilters,
        data: response?.data ?? [],
        isLoading,
        isError,
        error: error as Error | undefined,
        retry: refetch,
        page,
        totalPages: response?.meta ? Math.ceil(response.meta.total / limit) : 1,
        totalItems: response?.meta?.total ?? 0,
        setPage,
        sort,
        order,
        setSort,
        setOrder,
        handleSortChange,
      }),
      [
        filters,
        setFilter,
        resetFilters,
        response,
        isLoading,
        isError,
        error,
        refetch,
        page,
        sort,
        order,
        handleSortChange,
      ]
    );

    return <Context.Provider value={value}>{children}</Context.Provider>;
  }

  function useFilters(): CtxValue {
    const ctx = useContext(Context);
    if (!ctx) throw new Error(`useFilters must be used within its Provider`);
    return ctx;
  }

  return { Context, Provider, useFilters };
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/shared/workspace/createFilterContext.ts
git commit -m "feat(dashboard): add createFilterContext factory for standardized filter state"
```

---

### Task 6: Layout validation in DockviewWorkspace

**Files:**

- Modify: `apps/dashboard/src/shared/components/DockviewWorkspace.tsx`

- [ ] **Step 1: Add layout validation functions**

Add these functions above the `DockviewInner` component (around line 85, after the `loadFromStorage` function):

```tsx
// ---------------------------------------------------------------------------
// Layout validation — strip orphaned panels instead of resetting entire layout
// ---------------------------------------------------------------------------

function extractPanelIds(node: any): string[] {
  const ids: string[] = [];
  if (!node) return ids;
  if (node.id && node.type === 'leaf') {
    // leaf nodes contain panel views
    const views = node.data?.views ?? [];
    for (const view of views) {
      if (view.id) ids.push(view.id);
    }
  }
  // Recurse into branch children
  if (Array.isArray(node.data)) {
    for (const child of node.data) ids.push(...extractPanelIds(child));
  }
  if (node.data?.root) ids.push(...extractPanelIds(node.data.root));
  if (Array.isArray(node.children)) {
    for (const child of node.children) ids.push(...extractPanelIds(child));
  }
  return ids;
}

function stripOrphanedPanels(layout: any, validIds: Set<string>): any {
  if (!layout?.grid?.root) return null;

  const stripped = JSON.parse(JSON.stringify(layout)); // deep clone

  function cleanNode(node: any): boolean {
    if (node.type === 'leaf' && Array.isArray(node.data?.views)) {
      node.data.views = node.data.views.filter((v: any) => validIds.has(v.id));
      if (node.data.activeView && !validIds.has(node.data.activeView)) {
        node.data.activeView = node.data.views[0]?.id ?? null;
      }
      return node.data.views.length > 0;
    }
    if (Array.isArray(node.data)) {
      node.data = node.data.filter((child: any) => cleanNode(child));
      return node.data.length > 0;
    }
    return true;
  }

  const hasContent = cleanNode(stripped.grid.root);
  if (!hasContent) return null;

  // Also clean panels map and floating groups
  if (stripped.panels) {
    stripped.panels = Object.fromEntries(
      Object.entries(stripped.panels).filter(([id]) => validIds.has(id))
    );
  }

  return stripped;
}

function validateAndCleanLayout(
  layout: object,
  components: Record<string, unknown>
): object | null {
  const panelIds = extractPanelIds((layout as any)?.grid?.root);
  const validIds = new Set(Object.keys(components));
  const orphaned = panelIds.filter((id) => !validIds.has(id));

  if (orphaned.length === 0) return layout; // all valid

  console.warn('[DockviewWorkspace] Stripping orphaned panels from saved layout:', orphaned);
  return stripOrphanedPanels(layout, validIds);
}
```

- [ ] **Step 2: Update handleReady to use validation**

Replace the `handleReady` callback inside `DockviewInner` (approximately lines 186-209) with:

```tsx
const handleReady = useCallback(
  (event: DockviewReadyEvent) => {
    const api = event.api;
    let restored = false;

    // Try initialLayoutData (from layout profiles)
    if (initialLayoutData && typeof initialLayoutData === 'object') {
      const cleaned = validateAndCleanLayout(initialLayoutData, config.components);
      if (cleaned) {
        try {
          api.fromJSON(cleaned as any);
          restored = true;
        } catch {
          /* bad structure */
        }
      }
    }

    // Try localStorage
    if (!restored) {
      const stored = loadFromStorage(config.pageId);
      if (stored) {
        const cleaned = validateAndCleanLayout(stored, config.components);
        if (cleaned) {
          try {
            api.fromJSON(cleaned as any);
            restored = true;
          } catch {
            /* bad structure */
          }
        }
        if (!restored) localStorage.removeItem(storageKey(config.pageId));
      }
    }

    // Fall through to default preset
    if (!restored) config.buildPreset(api, config.defaultPreset);

    onApiReady(api);
    api.onDidLayoutChange(() => {
      saveToStorage(config.pageId, api);
      changeRef.current(api.toJSON());
    });
  },
  [config, onApiReady, initialLayoutData]
);
```

- [ ] **Step 3: Verify no TypeScript errors**

Run: `cd apps/dashboard && npx tsc --noEmit --project tsconfig.json 2>&1 | grep -i "DockviewWorkspace" | head -10`

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/shared/components/DockviewWorkspace.tsx
git commit -m "fix(dashboard): validate layouts before restore — strip orphaned panels instead of resetting"
```

---

### Task 7: Pull stats/actions/banner out of WorkspaceConfig into props

**Files:**

- Modify: `apps/dashboard/src/shared/components/DockviewWorkspace.tsx`

- [ ] **Step 1: Update WorkspaceConfig interface and DockviewWorkspace props**

In `DockviewWorkspace.tsx`, update the interface (around line 27-48):

```tsx
export interface WorkspaceConfig {
  pageId: string;
  title: string;
  subtitle?: string;
  components: Record<string, React.FC<IDockviewPanelProps>>;
  panels: PanelDefinition[];
  presets: LayoutPresetDefinition[];
  buildPreset: (api: DockviewApi, presetKey: string) => void;
  defaultPreset: string;
  /** Back navigation link (shows arrow before title) */
  backHref?: string;
  /** @deprecated Use stats prop on DockviewWorkspace instead */
  stats?: React.ReactNode;
  /** @deprecated Use actions prop on DockviewWorkspace instead */
  actions?: React.ReactNode;
  /** @deprecated Use banner prop on DockviewWorkspace instead */
  banner?: React.ReactNode;
  /** @deprecated Use stats + actions instead */
  headerRight?: React.ReactNode;
}

// ---------------------------------------------------------------------------
// Public component props
// ---------------------------------------------------------------------------

interface DockviewWorkspaceProps {
  config: WorkspaceConfig;
  /** Stats/badges rendered in center of header (reactive, safe to re-render) */
  stats?: React.ReactNode;
  /** Page-specific action buttons (reactive) */
  actions?: React.ReactNode;
  /** Static content below header, never a panel (reactive) */
  banner?: React.ReactNode;
}
```

- [ ] **Step 2: Update DockviewWorkspace component signature and rendering**

Change the component signature from `function DockviewWorkspace({ config }: Props)` to:

```tsx
export function DockviewWorkspace({ config, stats, actions, banner }: DockviewWorkspaceProps) {
```

Update the header rendering to prefer props over config fields (backward compatible):

```tsx
        {/* Center zone: stats */}
        {(stats ?? config.stats) && (
          <div className="flex items-center gap-2 mx-auto">
            {stats ?? config.stats}
          </div>
        )}

        ...

          {/* Page-specific actions */}
          {actions ?? config.actions ?? config.headerRight}
```

And the banner section:

```tsx
{
  /* Static banner */
}
{
  (banner ?? config.banner) && (
    <div className="shrink-0 border-b border-border">{banner ?? config.banner}</div>
  );
}
```

- [ ] **Step 3: Verify no TypeScript errors**

Existing pages pass stats/actions on the config object — this still works via the deprecated fields. New pages will pass them as props.

Run: `cd apps/dashboard && npx tsc --noEmit --project tsconfig.json 2>&1 | head -20`

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/shared/components/DockviewWorkspace.tsx
git commit -m "refactor(dashboard): support stats/actions/banner as DockviewWorkspace props"
```

---

## Phase 2: Campaigns (Reference Implementation)

### Task 8: CampaignFilterContext using createFilterContext

**Files:**

- Create: `apps/dashboard/src/features/campaigns/CampaignFilterContext.tsx`

- [ ] **Step 1: Create the campaign filter context**

```tsx
// apps/dashboard/src/features/campaigns/CampaignFilterContext.tsx
'use client';

import {
  createFilterContext,
  type PaginatedResponse,
} from '@/shared/workspace/createFilterContext';
import { apiClient } from '@/shared/api/api.client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CampaignFilters {
  status: string;
  platform: string;
  minScore: number;
  coordinationType: string;
  search: string;
}

export interface Campaign {
  campaign_id: string;
  name: string | null;
  slug: string;
  status: string;
  coordination_score: number;
  platforms: string[];
  account_count: number;
  observation_count: number | null;
  first_activity_at: string;
  last_activity_at: string;
  tactics: string[];
}

// ---------------------------------------------------------------------------
// Factory instantiation
// ---------------------------------------------------------------------------

const { Context, Provider, useFilters } = createFilterContext<CampaignFilters, Campaign>({
  queryKey: 'campaigns',
  defaultFilters: {
    status: 'all',
    platform: 'all',
    minScore: 0,
    coordinationType: 'all',
    search: '',
  },
  defaultSort: 'last_activity_at',
  defaultOrder: 'desc',
  pageSize: 50,
  fetcher: async ({ filters, sort, order, page, limit }) => {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(limit));
    params.set('sort', sort);
    params.set('order', order);
    if (filters.status !== 'all') params.set('status', filters.status);
    if (filters.platform !== 'all') params.set('platform', filters.platform);
    if (filters.minScore > 0) params.set('min_score', String(filters.minScore));
    if (filters.coordinationType !== 'all')
      params.set('coordination_type', filters.coordinationType);
    if (filters.search) params.set('search', filters.search);

    return apiClient<PaginatedResponse<Campaign>>(`/campaigns?${params.toString()}`);
  },
});

export const CampaignFilterContext = Context;
export const CampaignFilterProvider = Provider;
export const useCampaignFilters = useFilters;
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/features/campaigns/CampaignFilterContext.tsx
git commit -m "feat(dashboard): add CampaignFilterContext using createFilterContext factory"
```

---

### Task 9: Campaign smart data hooks

**Files:**

- Create: `apps/dashboard/src/features/campaigns/hooks/useCampaignListData.ts`
- Create: `apps/dashboard/src/features/campaigns/hooks/useCampaignBubblesData.ts`

- [ ] **Step 1: Create campaign list smart hook**

```tsx
// apps/dashboard/src/features/campaigns/hooks/useCampaignListData.ts
'use client';

import { useOptionalContext } from '@/shared/hooks/useOptionalContext';
import { CampaignFilterContext, type Campaign } from '../CampaignFilterContext';
import { useCampaignList } from '../CampaignListView.hook';
import type { PanelDataState } from '@/shared/components/PanelShell';

export interface CampaignListPanelData {
  campaigns: Campaign[];
  page: number;
  totalPages: number;
  sort: string;
  order: 'asc' | 'desc';
  onSortChange: (field: string) => void;
  onPageChange: (page: number) => void;
}

export function useCampaignListData(): PanelDataState<CampaignListPanelData> {
  const ctx = useOptionalContext(CampaignFilterContext);

  // Dedicated page — use coordinated filter state
  if (ctx) {
    return {
      data:
        ctx.data.length > 0 || !ctx.isLoading
          ? {
              campaigns: ctx.data,
              page: ctx.page,
              totalPages: ctx.totalPages,
              sort: ctx.sort,
              order: ctx.order,
              onSortChange: ctx.handleSortChange,
              onPageChange: ctx.setPage,
            }
          : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.data.length === 0,
      isError: ctx.isError,
      error: ctx.error,
      retry: ctx.retry,
    };
  }

  // Workspace fallback — use existing hook with defaults
  const { campaigns, isLoading, isError } = useCampaignList();
  return {
    data: !isLoading
      ? {
          campaigns,
          page: 1,
          totalPages: 1,
          sort: 'last_activity_at',
          order: 'desc' as const,
          onSortChange: () => {},
          onPageChange: () => {},
        }
      : undefined,
    isLoading,
    isEmpty: !isLoading && campaigns.length === 0,
    isError,
    error: undefined,
    retry: () => window.location.reload(),
  };
}
```

- [ ] **Step 2: Create campaign bubbles smart hook**

```tsx
// apps/dashboard/src/features/campaigns/hooks/useCampaignBubblesData.ts
'use client';

import { useOptionalContext } from '@/shared/hooks/useOptionalContext';
import { CampaignFilterContext, type Campaign } from '../CampaignFilterContext';
import { useCampaignList } from '../CampaignListView.hook';
import type { PanelDataState } from '@/shared/components/PanelShell';

export interface CampaignBubblesPanelData {
  campaigns: Campaign[];
}

export function useCampaignBubblesData(): PanelDataState<CampaignBubblesPanelData> {
  const ctx = useOptionalContext(CampaignFilterContext);

  if (ctx) {
    return {
      data: !ctx.isLoading ? { campaigns: ctx.data } : undefined,
      isLoading: ctx.isLoading,
      isEmpty: !ctx.isLoading && ctx.data.length === 0,
      isError: ctx.isError,
      error: ctx.error,
      retry: ctx.retry,
    };
  }

  const { campaigns, isLoading, isError } = useCampaignList();
  return {
    data: !isLoading ? { campaigns } : undefined,
    isLoading,
    isEmpty: !isLoading && campaigns.length === 0,
    isError,
    error: undefined,
    retry: () => window.location.reload(),
  };
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/features/campaigns/hooks/useCampaignListData.ts apps/dashboard/src/features/campaigns/hooks/useCampaignBubblesData.ts
git commit -m "feat(dashboard): add campaign smart data hooks with context fallback"
```

---

### Task 10: Campaign panel components

**Files:**

- Create: `apps/dashboard/src/features/campaigns/panels/CampaignListPanel.tsx`
- Create: `apps/dashboard/src/features/campaigns/panels/CampaignFiltersPanel.tsx`
- Create: `apps/dashboard/src/features/campaigns/panels/CampaignBubblesPanel.tsx`
- Create: `apps/dashboard/src/features/campaigns/panels/CampaignTacticMatrixPanel.tsx`
- Create: `apps/dashboard/src/features/campaigns/panels/CampaignCoordinationRadarPanel.tsx`
- Create: `apps/dashboard/src/features/campaigns/panels/index.ts`

- [ ] **Step 1: Create CampaignListPanel**

```tsx
// apps/dashboard/src/features/campaigns/panels/CampaignListPanel.tsx
'use client';

import { useCallback, useMemo, useState } from 'react';
import { PanelShell } from '@/shared/components/PanelShell';
import { useCampaignListData } from '../hooks/useCampaignListData';
import { CampaignListRow } from '../CampaignListRow';
import { useBookmarks } from '@/shared/hooks/useBookmarks.hook';
import { useToast } from '@/shared/components/ToastProvider';
import { exportToCsv } from '@/shared/utils/export';

export function CampaignListPanel() {
  const state = useCampaignListData();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false);
  const { bookmarks, toggleBookmark, isBookmarked } = useBookmarks();
  const { toast } = useToast();

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  return (
    <PanelShell state={state} emptyMessage="No campaigns detected">
      {({ campaigns }) => {
        const visible = showBookmarkedOnly
          ? campaigns.filter((c) => isBookmarked(c.campaign_id))
          : campaigns;

        return (
          <div className="space-y-2">
            <div className="flex items-center gap-3 px-4 py-2 text-xs text-content-muted">
              <span className="font-medium">
                {visible.length} campaign{visible.length !== 1 ? 's' : ''}
              </span>
            </div>
            {visible.map((c) => (
              <CampaignListRow
                key={c.campaign_id}
                campaign={c}
                selected={selectedIds.has(c.campaign_id)}
                onToggleSelect={toggleSelect}
                bulkMode={selectedIds.size > 0}
                bookmarked={isBookmarked(c.campaign_id)}
                onToggleBookmark={(cid: string) => {
                  const was = isBookmarked(cid);
                  toggleBookmark(cid);
                  toast(was ? 'Bookmark removed' : 'Campaign bookmarked', 'success');
                }}
              />
            ))}
          </div>
        );
      }}
    </PanelShell>
  );
}
```

- [ ] **Step 2: Create CampaignFiltersPanel**

```tsx
// apps/dashboard/src/features/campaigns/panels/CampaignFiltersPanel.tsx
'use client';

import { useOptionalContext } from '@/shared/hooks/useOptionalContext';
import { CampaignFilterContext } from '../CampaignFilterContext';
import { CampaignListFilters } from '../CampaignListFilters';
import { PanelShellBasic } from '@/shared/components/PanelShell';

export function CampaignFiltersPanel() {
  const ctx = useOptionalContext(CampaignFilterContext);

  // On dedicated page with filter context, wire up the filters
  // On workspace without context, show a static placeholder
  if (!ctx) {
    return (
      <PanelShellBasic>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-content-muted">
          <p className="text-xs">Use the Campaigns page for full filter controls</p>
        </div>
      </PanelShellBasic>
    );
  }

  return (
    <PanelShellBasic>
      <CampaignListFilters />
    </PanelShellBasic>
  );
}
```

- [ ] **Step 3: Create CampaignBubblesPanel**

```tsx
// apps/dashboard/src/features/campaigns/panels/CampaignBubblesPanel.tsx
'use client';

import { PanelShell } from '@/shared/components/PanelShell';
import { useCampaignBubblesData } from '../hooks/useCampaignBubblesData';
import { CampaignBubbleView } from '../CampaignBubbleView';

export function CampaignBubblesPanel() {
  const state = useCampaignBubblesData();

  return (
    <PanelShell state={state} emptyMessage="No campaigns to visualize">
      {({ campaigns }) => <CampaignBubbleView campaigns={campaigns} />}
    </PanelShell>
  );
}
```

- [ ] **Step 4: Create CampaignTacticMatrixPanel**

```tsx
// apps/dashboard/src/features/campaigns/panels/CampaignTacticMatrixPanel.tsx
'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { CampaignTacticMatrix } from '../CampaignTacticMatrix';

export function CampaignTacticMatrixPanel() {
  return (
    <PanelShellBasic>
      <CampaignTacticMatrix />
    </PanelShellBasic>
  );
}
```

- [ ] **Step 5: Create CampaignCoordinationRadarPanel**

```tsx
// apps/dashboard/src/features/campaigns/panels/CampaignCoordinationRadarPanel.tsx
'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { CampaignCoordinationRadar } from '../CampaignCoordinationRadar';

export function CampaignCoordinationRadarPanel() {
  return (
    <PanelShellBasic>
      <CampaignCoordinationRadar />
    </PanelShellBasic>
  );
}
```

- [ ] **Step 6: Create the panel index**

```tsx
// apps/dashboard/src/features/campaigns/panels/index.ts
import { CampaignListPanel } from './CampaignListPanel';
import { CampaignFiltersPanel } from './CampaignFiltersPanel';
import { CampaignBubblesPanel } from './CampaignBubblesPanel';
import { CampaignTacticMatrixPanel } from './CampaignTacticMatrixPanel';
import { CampaignCoordinationRadarPanel } from './CampaignCoordinationRadarPanel';

export const campaignPanelComponents: Record<string, React.FC> = {
  'campaign-filters': CampaignFiltersPanel,
  'campaign-list': CampaignListPanel,
  'campaign-bubbles': CampaignBubblesPanel,
  'campaign-tactic-matrix': CampaignTacticMatrixPanel,
  'campaign-coordination-radar': CampaignCoordinationRadarPanel,
};
```

- [ ] **Step 7: Commit**

```bash
git add apps/dashboard/src/features/campaigns/panels/
git commit -m "feat(dashboard): add campaign panel components using new architecture"
```

---

### Task 11: Campaign list page — new standard structure

**Files:**

- Create: `apps/dashboard/src/features/campaigns/campaigns.page.tsx`
- Modify: `apps/dashboard/src/app/campaigns/page.tsx` (rewrite to thin route)

- [ ] **Step 1: Create the feature page component**

```tsx
// apps/dashboard/src/features/campaigns/campaigns.page.tsx
'use client';

import dynamic from 'next/dynamic';
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';
import { campaignPanelComponents } from './panels';
import { CAMPAIGNS_PANELS, CAMPAIGNS_PRESETS, buildCampaignsPreset } from './campaigns.workspace';
import { useCampaignFilters } from './CampaignFilterContext';
import { useCallback } from 'react';
import { exportToCsv } from '@/shared/utils/export';
import { useToast } from '@/shared/components/ToastProvider';

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then((m) => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> }
);

const config: WorkspaceConfig = {
  pageId: 'campaigns',
  title: 'Campaign Intelligence',
  subtitle: 'Active CIB operations and coordination patterns',
  components: campaignPanelComponents as any,
  panels: CAMPAIGNS_PANELS,
  presets: CAMPAIGNS_PRESETS,
  buildPreset: buildCampaignsPreset,
  defaultPreset: 'constellation',
};

// ---------------------------------------------------------------------------
// Header widgets (reactive — use filter context)
// ---------------------------------------------------------------------------

function CampaignStatsBadges() {
  const { data, isLoading } = useCampaignFilters();
  if (isLoading || data.length === 0) return null;

  return (
    <>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-content">{data.length}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">
          campaign{data.length !== 1 ? 's' : ''}
        </span>
      </div>
      <div className="flex items-center gap-3 text-xs text-content-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          High
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Med
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-green-500" />
          Low
        </span>
      </div>
    </>
  );
}

function CampaignActionButtons() {
  const { data, isLoading } = useCampaignFilters();
  const { toast } = useToast();

  const handleExport = useCallback(() => {
    const headers = [
      'Name',
      'Slug',
      'Status',
      'Coordination Score',
      'Platforms',
      'Accounts',
      'Observations',
      'First Activity',
      'Last Activity',
    ];
    const rows = data.map((c) => [
      c.name ?? '',
      c.slug,
      c.status,
      c.coordination_score,
      c.platforms.join('; '),
      c.account_count,
      c.observation_count ?? '',
      c.first_activity_at,
      c.last_activity_at,
    ]);
    exportToCsv('campaigns.csv', headers, rows);
    toast('CSV exported', 'success');
  }, [data, toast]);

  if (isLoading || data.length === 0) return null;

  return (
    <button
      onClick={handleExport}
      className="flex items-center gap-1.5 rounded border border-border bg-gray-800/60 px-2 py-0.5 text-[10px] font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
    >
      <svg
        className="h-3 w-3"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
        />
      </svg>
      Export
    </button>
  );
}

// ---------------------------------------------------------------------------
// Page inner
// ---------------------------------------------------------------------------

export function CampaignsPageInner() {
  return (
    <DockviewWorkspace
      config={config}
      stats={<CampaignStatsBadges />}
      actions={<CampaignActionButtons />}
    />
  );
}
```

- [ ] **Step 2: Rewrite the route file**

```tsx
// apps/dashboard/src/app/campaigns/page.tsx
import { Suspense } from 'react';
import { CampaignFilterProvider } from '@/features/campaigns/CampaignFilterContext';
import { CampaignsPageInner } from '@/features/campaigns/campaigns.page';
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback';

export default function CampaignsPage() {
  return (
    <Suspense fallback={<WorkspaceLoadingFallback />}>
      <CampaignFilterProvider>
        <CampaignsPageInner />
      </CampaignFilterProvider>
    </Suspense>
  );
}
```

- [ ] **Step 3: Verify the app builds**

Run: `cd apps/dashboard && npx next build 2>&1 | tail -20`

If there are import errors (e.g., `CampaignListFilters` expecting different props now that it should read from context), fix them. The `CampaignListFilters` component may need to be updated to read from `useCampaignFilters()` instead of receiving props.

- [ ] **Step 4: Commit**

```bash
git add apps/dashboard/src/features/campaigns/campaigns.page.tsx apps/dashboard/src/app/campaigns/page.tsx
git commit -m "refactor(dashboard): migrate campaigns page to standard workspace structure"
```

---

### Task 12: Wire CampaignListFilters to filter context

**Files:**

- Modify: `apps/dashboard/src/features/campaigns/CampaignListFilters.tsx`

- [ ] **Step 1: Update CampaignListFilters to consume filter context**

The existing `CampaignListFilters` component (441 lines) likely receives filter props or manages its own state. It needs to be updated to read from and write to `useCampaignFilters()`.

Read the file first, then update it to:

1. Import `useCampaignFilters` from `./CampaignFilterContext`
2. Replace all prop-based or local filter state with context values
3. Call `ctx.setFilter(key, value)` for each filter change
4. Call `ctx.resetFilters()` for the reset action

The component should have NO props — it reads everything from context. This makes it work identically whether rendered as a panel or inline.

- [ ] **Step 2: Verify no TypeScript errors**

Run: `cd apps/dashboard && npx tsc --noEmit 2>&1 | grep -i "CampaignListFilters" | head -10`

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/features/campaigns/CampaignListFilters.tsx
git commit -m "refactor(dashboard): wire CampaignListFilters to CampaignFilterContext"
```

---

### Task 13: Campaign detail page migration

**Files:**

- Modify: `apps/dashboard/src/app/campaigns/[id]/page.tsx` (rewrite to thin route)

- [ ] **Step 1: Read the existing campaign detail page to understand its context provider pattern**

The detail page at `apps/dashboard/src/app/campaigns/[id]/page.tsx` (342 lines) should already use a detail context provider pattern. Verify and update to:

1. Thin route file wrapping in `Suspense` + `CampaignDetailProvider`
2. Feature page component with module-level `config`
3. Panel components in a `panels/` directory (or reuse existing wrappers if they're already following the pattern)

Since the detail page uses `campaign-detail.workspace.ts` which has 14 panels, and those panels need `CampaignDetailContext`, the migration here is primarily:

- Ensure the route file is thin
- Ensure config is module-level
- Use `next/dynamic` for DockviewWorkspace
- Use `backHref: '/campaigns'`

- [ ] **Step 2: Rewrite to standard structure**

Follow the same pattern as Task 11 but with:

- `pageId: \`campaign-${id}\``
- `backHref: '/campaigns'`
- Import from `campaign-detail.workspace.ts` for panels/presets/builder
- Panel components remain in the detail page file (they need the detail context which is page-specific)

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/app/campaigns/[id]/page.tsx
git commit -m "refactor(dashboard): migrate campaign detail page to standard workspace structure"
```

---

### Task 14: Central panel registry (initial)

**Files:**

- Create: `apps/dashboard/src/shared/workspace/panel-registry.ts`

- [ ] **Step 1: Create the registry with campaigns as the first entry**

```tsx
// apps/dashboard/src/shared/workspace/panel-registry.ts
import { campaignPanelComponents } from '@/features/campaigns/panels';

// Central panel registry — aggregates all feature panels for the universal workspace.
// Features are added here as they migrate to the new panel architecture.
// Once all features migrate, WorkspacePanelWrappers.tsx is deleted.

export const allPanelComponents: Record<string, React.FC> = {
  ...campaignPanelComponents,
  // ...accountPanelComponents,     // Phase 3
  // ...entityPanelComponents,      // Phase 3
  // ...alertPanelComponents,       // Phase 3
  // ...networkPanelComponents,     // Phase 3
  // ...auditPanelComponents,       // Phase 3
  // ...homePanelComponents,        // Phase 3
  // ...activityPanelComponents,    // Phase 3
  // ...investigationPanelComponents, // Phase 3
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/shared/workspace/panel-registry.ts
git commit -m "feat(dashboard): add central panel registry — campaigns first"
```

---

## Phase 3: Remaining List Pages

Each page follows the identical migration pattern from Phase 2. For each feature:

1. Create `features/{feature}/panels/` directory with panel components using smart hooks
2. Create smart data hooks in `features/{feature}/hooks/`
3. Migrate or create filter context using `createFilterContext`
4. Create `features/{feature}/{feature}.page.tsx` feature page component
5. Rewrite `app/{feature}/page.tsx` to thin route file
6. Add to central `panel-registry.ts`
7. Commit

### Task 15: Accounts migration

**Files:**

- Create: `apps/dashboard/src/features/accounts/panels/AccountTablePanel.tsx`
- Create: `apps/dashboard/src/features/accounts/panels/AccountScatterPlotPanel.tsx`
- Create: `apps/dashboard/src/features/accounts/panels/ScoreHeatmapPanel.tsx`
- Create: `apps/dashboard/src/features/accounts/panels/AccountFiltersPanel.tsx`
- Create: `apps/dashboard/src/features/accounts/panels/index.ts`
- Create: `apps/dashboard/src/features/accounts/hooks/useAccountTableData.ts`
- Modify: `apps/dashboard/src/features/accounts/AccountFilterContext.tsx` (rewrite using factory)
- Create: `apps/dashboard/src/features/accounts/accounts.page.tsx`
- Modify: `apps/dashboard/src/app/accounts/page.tsx` (rewrite to thin route)
- Modify: `apps/dashboard/src/shared/workspace/panel-registry.ts` (add accounts)

Follow the exact same pattern as Tasks 8-11 but for accounts. The existing `AccountFilterContext.tsx` (222 lines) already has the filter pattern — rewrite it using `createFilterContext` to reduce boilerplate. The existing `AccountTable.tsx` stays as a presentational component but the panel wrapper (`AccountTablePanel`) uses the new `DataTable` declarative component instead.

Key differences from campaigns:

- Uses existing `useAccountList` base hook
- Filter context already exists — rewrite to factory pattern
- Has `scatterAccounts` (separate query for scatter plot with limit: 100) — handle this with a second query in the smart hook, or a separate hook for the scatter panel
- `AccountTable` currently receives all props — in the new architecture, `AccountTablePanel` calls `useAccountTableData()` which provides everything

- [ ] **Step 1-7: Follow campaign pattern**

Commit: `refactor(dashboard): migrate accounts page to standard workspace structure`

---

### Task 16: Entities migration

**Files:** Same pattern as Task 15 but for entities.

Key differences:

- Has a lazy-loaded graph component (use `next/dynamic`)
- `EntityFilterContext` (221 lines) — rewrite with factory
- Entity graph panel uses `!p-0` class override on PanelShell
- Has computed fields `totalMentions`, `topType` — add these as extra fields on the filter context (extend the factory's return value in the provider)

- [ ] **Step 1-7: Follow campaign pattern**

Commit: `refactor(dashboard): migrate entities page to standard workspace structure`

---

### Task 17: Alerts migration

**Files:** Same pattern for alerts.

Key differences:

- 6 panels: alert-feed, alert-stats, alert-timeline, alert-filters, alert-response, alert-geographic
- Needs a new `AlertFilterContext` using factory (may already exist — check first)
- `AlertFeed` component receives `onAcknowledge`, `onDismiss` callbacks — these come from the context or hooks

- [ ] **Step 1-7: Follow campaign pattern**

Commit: `refactor(dashboard): migrate alerts page to standard workspace structure`

---

### Task 18: Investigations migration

**Files:** Same pattern for investigations list.

Key differences:

- 3 list panels: investigation-list, investigation-filters, investigation-stats
- Simpler than other pages
- Has `New Investigation` modal as an action button

- [ ] **Step 1-7: Follow campaign pattern**

Commit: `refactor(dashboard): migrate investigations page to standard workspace structure`

---

### Task 19: Audit migration

**Files:** Same pattern for audit.

Key differences:

- 4 panels: audit-log, audit-timeline, audit-actions, audit-actors
- Audit log is currently inline in `WorkspacePanelWrappers.tsx` — needs its own presentational component
- Has filter dropdowns in actions bar

- [ ] **Step 1-7: Follow campaign pattern**

Commit: `refactor(dashboard): migrate audit page to standard workspace structure`

---

### Task 20: Network migration

**Files:** Same pattern for network.

Key differences:

- 8 panels (most complex page)
- Network graph is lazy-loaded (use `next/dynamic`)
- Several panels are context placeholders in workspace (neighborhood, path-finder, time-slider, selection) — keep those as context-aware panels
- Has `NETWORK_DEFAULT_PARAMS` for fallback queries

- [ ] **Step 1-7: Follow campaign pattern**

Commit: `refactor(dashboard): migrate network page to standard workspace structure`

---

### Task 21: Home page migration

**Files:** Same pattern but simpler — no filter context needed.

Key differences:

- 16 panels (including FinOps)
- No filter context — all panels are standalone
- Smart hooks just wrap direct API calls (no context fallback needed since home panels are always standalone)
- Still move panels to `features/home/panels/` for consistency

- [ ] **Step 1-7: Follow campaign pattern (minus filter context)**

Commit: `refactor(dashboard): migrate home page to standard workspace structure`

---

### Task 22: Activity page migration

**Files:** Same pattern, no filter context.

Key differences:

- 10+ panels including charts that come from `ActivityCharts.tsx` (renders different chart types based on panel ID)
- May need to split `ActivityCharts` into individual panel components, or keep it as a multi-mode component with the panel wrapper selecting which chart to show

- [ ] **Step 1-7: Follow campaign pattern (minus filter context)**

Commit: `refactor(dashboard): migrate activity page to standard workspace structure`

---

## Phase 4: Detail Pages

### Task 23: Account detail migration

**Files:**

- Create: `apps/dashboard/src/features/accounts/panels/detail/` (21 panel components)
- Create: `apps/dashboard/src/features/accounts/account-detail.page.tsx`
- Modify: `apps/dashboard/src/app/accounts/[id]/page.tsx` (thin route)

Follow standard detail page pattern:

- Thin route wraps in `Suspense` + `AccountDetailProvider`
- Feature page has module-level config with `pageId: \`account-${id}\``
- Panel components use `useOptionalContext(AccountDetailContext)` — show full content when context available, show "Open an account..." placeholder when not

- [ ] **Steps: Follow campaign detail pattern from Task 13**

Commit: `refactor(dashboard): migrate account detail page to standard workspace structure`

---

### Task 24: Entity detail migration

**Files:** Same pattern for entity detail (8 panels).

Commit: `refactor(dashboard): migrate entity detail page to standard workspace structure`

---

### Task 25: Investigation detail migration

**Files:** Same pattern for investigation detail (5 panels).

Commit: `refactor(dashboard): migrate investigation detail page to standard workspace structure`

---

## Phase 5: Cleanup

### Task 26: Migrate universal workspace page to central registry

**Files:**

- Modify: `apps/dashboard/src/shared/workspace/panel-registry.ts` (add all remaining features)
- Modify: `apps/dashboard/src/app/workspace/page.tsx` or `apps/dashboard/src/features/workspace/workspace.page.tsx`

- [ ] **Step 1: Ensure all features are in the registry**

Update `panel-registry.ts` to import and spread all feature panel components.

- [ ] **Step 2: Update workspace page to use central registry**

The universal workspace page should import `allPanelComponents` from the registry instead of from `WorkspacePanelWrappers.tsx`.

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/shared/workspace/panel-registry.ts apps/dashboard/src/app/workspace/page.tsx
git commit -m "refactor(dashboard): universal workspace page uses central panel registry"
```

---

### Task 27: Delete WorkspacePanelWrappers.tsx

**Files:**

- Delete: `apps/dashboard/src/features/workspace/WorkspacePanelWrappers.tsx` (759 lines)

- [ ] **Step 1: Verify no imports reference the old file**

Run: `cd apps/dashboard && grep -r "WorkspacePanelWrappers" src/ --include="*.ts" --include="*.tsx"`

If any imports remain, update them to use the central registry or feature panel exports.

- [ ] **Step 2: Delete the file**

```bash
rm apps/dashboard/src/features/workspace/WorkspacePanelWrappers.tsx
```

- [ ] **Step 3: Verify build**

Run: `cd apps/dashboard && npx tsc --noEmit 2>&1 | head -20`

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "chore(dashboard): delete WorkspacePanelWrappers.tsx — replaced by central panel registry"
```

---

### Task 28: Remove deprecated PanelShell exports and old patterns

**Files:**

- Modify: `apps/dashboard/src/shared/components/DockviewWorkspace.tsx` (remove deprecated re-exports)

- [ ] **Step 1: Remove legacy PanelShell re-export from DockviewWorkspace**

Once all panels import from `@/shared/components/PanelShell` directly, remove the backward-compatible re-exports added in Task 3 Step 2.

- [ ] **Step 2: Remove deprecated fields from WorkspaceConfig interface**

Remove `stats`, `actions`, `banner`, `headerRight` from `WorkspaceConfig` (all pages now pass them as props).

- [ ] **Step 3: Update DockviewWorkspace to remove fallback rendering**

Remove the `stats ?? config.stats` fallback patterns — just use props directly.

- [ ] **Step 4: Verify build**

Run: `cd apps/dashboard && npx tsc --noEmit 2>&1 | head -20`

- [ ] **Step 5: Commit**

```bash
git add apps/dashboard/src/shared/components/DockviewWorkspace.tsx
git commit -m "chore(dashboard): remove deprecated WorkspaceConfig fields — all pages use props"
```

---

### Task 29: Final cleanup — remove orphaned files

**Files:**

- Delete any orphaned loading/empty/error components no longer referenced
- Remove manual `useEffect` dynamic import patterns if any survive

- [ ] **Step 1: Search for orphaned patterns**

```bash
cd apps/dashboard/src
# Find manual dynamic imports that should be next/dynamic
grep -rn "useState.*null.*useEffect.*import(" --include="*.tsx" | grep -v node_modules
```

- [ ] **Step 2: Fix any remaining manual dynamic imports**

Replace with `next/dynamic` pattern.

- [ ] **Step 3: Final full build verification**

Run: `cd apps/dashboard && npx next build 2>&1 | tail -30`

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "chore(dashboard): final cleanup — remove orphaned patterns and manual dynamic imports"
```

---

## Verification Checklist

After all tasks complete, verify:

- [ ] `npx tsc --noEmit` passes with no errors
- [ ] `npx next build` succeeds
- [ ] Campaign page loads, filters work, layout persists across reload
- [ ] Renaming a panel ID in workspace config and reloading does NOT reset the entire layout (validates Task 6)
- [ ] Universal workspace page shows panels from all features
- [ ] Each list page has Suspense + FilterProvider wrapper
- [ ] No imports reference `WorkspacePanelWrappers.tsx`
- [ ] No manual `useEffect` + dynamic import patterns remain
- [ ] Each panel works on its dedicated page AND on the universal workspace
