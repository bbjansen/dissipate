'use client'

import { Suspense, useEffect, useState } from 'react'
import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import {
  ENTITIES_PANELS,
  ENTITIES_PRESETS,
  buildEntitiesPreset,
} from '@/features/entities/entities.workspace'
import {
  EntityFilterProvider,
  useEntityFilters,
  ENTITY_TYPES,
} from '@/features/entities/EntityFilterContext'
import { EntityTable } from '@/features/entities/EntityTable'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'
import type { EntityGraphResponse } from '@/features/entities/hooks/useEntities'

// ---------------------------------------------------------------------------
// Lazy-loaded EntityGraphInner (SSR-unsafe: uses sigma, graphology)
// ---------------------------------------------------------------------------

function LazyEntityGraph({ data }: { data: EntityGraphResponse }) {
  const [GraphComponent, setGraphComponent] = useState<
    typeof import('@/features/entities/EntityGraph').EntityGraphInner | null
  >(null)

  useEffect(() => {
    let cancelled = false
    import('@/features/entities/EntityGraph').then((mod) => {
      if (!cancelled) setGraphComponent(() => mod.EntityGraphInner)
    })
    return () => { cancelled = true }
  }, [])

  if (!GraphComponent) {
    return (
      <div className="flex h-full items-center justify-center">
        <svg className="h-8 w-8 animate-spin text-cyan-500/60" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    )
  }

  return <GraphComponent data={data} />
}

// ---------------------------------------------------------------------------
// Panel wrapper components -- consume filter context
// ---------------------------------------------------------------------------

function EntityGraphPanel() {
  const { graphData, graphLoading, isLoading } = useEntityFilters()

  if (isLoading || graphLoading) {
    return <PanelShell><LoadingSkeleton count={1} className="h-80" /></PanelShell>
  }
  if (!graphData) {
    return (
      <PanelShell>
        <div className="flex h-full items-center justify-center text-xs text-content-muted">
          No graph data available
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell className="!p-0">
      <LazyEntityGraph data={graphData} />
    </PanelShell>
  )
}

function EntityTablePanel() {
  const {
    entities, page, totalPages, setPage,
    sort, order, handleSortChange, isLoading, resetFilters,
  } = useEntityFilters()

  if (isLoading) return <PanelShell><LoadingSkeleton count={8} className="h-12" /></PanelShell>
  if (entities.length === 0) return <PanelShell><EmptyState /></PanelShell>

  return (
    <PanelShell>
      <EntityTable
        entities={entities}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        sort={sort}
        order={order}
        onSortChange={handleSortChange}
        onResetSearch={resetFilters}
      />
    </PanelShell>
  )
}

function EmptyState() {
  const { resetFilters } = useEntityFilters()
  return (
    <div className="flex flex-col items-center justify-center py-20 px-4">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-800 ring-1 ring-gray-700">
        <svg className="h-7 w-7 text-content-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
          <line x1="12" y1="22" x2="12" y2="15.5" />
          <polyline points="22 8.5 12 15.5 2 8.5" />
        </svg>
      </div>
      <p className="text-xs font-semibold text-content">No entities found</p>
      <p className="mt-1.5 text-xs text-content-muted text-center max-w-xs">
        No entities match the current filter criteria. Try adjusting the type or mention thresholds.
      </p>
      <button
        onClick={resetFilters}
        className="mt-4 rounded-lg border border-border bg-gray-800 px-4 py-1.5 text-xs font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
      >
        Reset filters
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Header stats badges
// ---------------------------------------------------------------------------

function EntityStatsBadges() {
  const { totalEntities, totalMentions, topType, isLoading } = useEntityFilters()

  if (isLoading) return null

  return (
    <>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-content">{totalEntities.toLocaleString()}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">total</span>
      </div>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-accent">{totalMentions.toLocaleString()}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">mentions</span>
      </div>
      <div className="rounded bg-surface-card px-2 py-0.5 text-center">
        <span className="font-mono tabular-nums text-xs font-bold text-purple-400">{topType}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-content-muted">top</span>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Header action controls (filters)
// ---------------------------------------------------------------------------

function EntityActionControls() {
  const {
    entityType, setEntityType, minMentions, setMinMentions,
    searchInput, setSearchInput, search, setSearch, handleSearchSubmit,
  } = useEntityFilters()

  return (
    <div className="flex items-center gap-2">
      {/* Entity type dropdown */}
      <select
        value={entityType}
        onChange={(e) => setEntityType(e.target.value)}
        className="rounded border border-border bg-gray-800/80 px-2 py-0.5 text-[10px] text-content outline-none transition-colors focus:border-cyan-500/50"
      >
        {ENTITY_TYPES.map((t) => (
          <option key={t.value} value={t.value}>{t.label}</option>
        ))}
      </select>

      {/* Min mentions slider */}
      <div className="flex items-center gap-1">
        <span className="text-[9px] uppercase tracking-wider text-content-muted">Min</span>
        <input
          type="range"
          min={1}
          max={100}
          value={minMentions}
          onChange={(e) => setMinMentions(Number(e.target.value))}
          className="h-1 w-16 cursor-pointer appearance-none rounded-full bg-gray-700 accent-cyan-500"
        />
        <span className="min-w-[1.5rem] text-right font-mono tabular-nums text-[10px] text-content-secondary">
          {minMentions}
        </span>
      </div>

      {/* Search */}
      <form onSubmit={handleSearchSubmit} className="flex items-center gap-1">
        <div className="relative">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search..."
            className="w-28 rounded border border-border bg-gray-800/80 px-2 py-0.5 pr-6 text-[10px] text-content placeholder-content-muted outline-none transition-colors focus:border-cyan-500/50"
          />
          <button
            type="submit"
            className="absolute inset-y-0 right-0 flex items-center px-1.5 text-content-muted transition-colors hover:text-white"
          >
            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>
        </div>
        {search && (
          <button
            type="button"
            onClick={() => { setSearch(''); setSearchInput('') }}
            className="rounded bg-gray-800 px-1.5 py-0.5 text-[9px] text-content-secondary transition-colors hover:bg-gray-700 hover:text-white"
          >
            Clear
          </button>
        )}
      </form>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'entity-graph': () => <EntityGraphPanel />,
  'entity-table': () => <EntityTablePanel />,
}

// ---------------------------------------------------------------------------
// Inner page (needs Suspense boundary for useSearchParams in context)
// ---------------------------------------------------------------------------

function EntitiesPageInner() {
  const [Workspace, setWorkspace] = useState<typeof import('@/shared/components/DockviewWorkspace').DockviewWorkspace | null>(null)

  useEffect(() => {
    let cancelled = false
    import('@/shared/components/DockviewWorkspace').then((mod) => {
      if (!cancelled) setWorkspace(() => mod.DockviewWorkspace)
    })
    return () => { cancelled = true }
  }, [])

  if (!Workspace) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <div className="flex items-center gap-3 text-xs text-content-muted">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  const entitiesConfig: WorkspaceConfig = {
    pageId: 'entities',
    title: 'Entity Explorer',
    subtitle: 'Digital assets, subjects, and targets across the observation network',
    components: panelComponents,
    panels: ENTITIES_PANELS,
    presets: ENTITIES_PRESETS,
    buildPreset: buildEntitiesPreset,
    defaultPreset: 'explorer',
    stats: <EntityStatsBadges />,
    actions: <EntityActionControls />,
  }

  return <Workspace config={entitiesConfig} />
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function EntitiesPage() {
  return (
    <Suspense fallback={<div className="p-6"><LoadingSkeleton count={4} className="h-20" /></div>}>
      <EntityFilterProvider>
        <EntitiesPageInner />
      </EntityFilterProvider>
    </Suspense>
  )
}
