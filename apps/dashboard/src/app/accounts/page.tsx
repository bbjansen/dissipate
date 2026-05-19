'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import {
  ACCOUNTS_PANELS,
  ACCOUNTS_PRESETS,
  buildAccountsPreset,
} from '@/features/accounts/accounts.workspace'
import {
  AccountFilterProvider,
  useAccountFilters,
} from '@/features/accounts/AccountFilterContext'
import { AccountTable } from '@/features/accounts/AccountTable'
import { AccountScatterPlot } from '@/features/accounts/AccountScatterPlot'
import { ScoreHeatmap } from '@/features/accounts/ScoreHeatmap'
import { AccountFilters } from '@/features/accounts/AccountFilters'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'
import { exportToCsv } from '@/shared/utils/export'

// ---------------------------------------------------------------------------
// Panel wrapper components — consume filter context
// ---------------------------------------------------------------------------

function AccountTablePanel() {
  const {
    accounts, page, totalPages, setPage,
    sort, order, handleSortChange, isLoading,
  } = useAccountFilters()

  if (isLoading) return <PanelShell><LoadingSkeleton count={8} className="h-12" /></PanelShell>
  if (accounts.length === 0) return <PanelShell><EmptyState /></PanelShell>

  return (
    <PanelShell>
      <AccountTable
        accounts={accounts}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        sort={sort}
        order={order}
        onSortChange={handleSortChange}
      />
    </PanelShell>
  )
}

function AccountScatterPlotPanel() {
  const { scatterAccounts, scatterLoading, isLoading } = useAccountFilters()

  if (isLoading || scatterLoading) return <PanelShell><LoadingSkeleton count={1} className="h-80" /></PanelShell>

  return (
    <PanelShell>
      <AccountScatterPlot accounts={scatterAccounts} />
    </PanelShell>
  )
}

function ScoreHeatmapPanel() {
  const { accounts, isLoading } = useAccountFilters()

  if (isLoading) return <PanelShell><LoadingSkeleton count={1} className="h-80" /></PanelShell>
  if (accounts.length === 0) return <PanelShell><EmptyState /></PanelShell>

  return (
    <PanelShell>
      <ScoreHeatmap accounts={accounts} />
    </PanelShell>
  )
}

function AccountFiltersPanel() {
  const {
    minAutomation, minCoordination, platform,
    sort, order, search,
    setMinAutomation, setMinCoordination, setPlatform,
    handleSortChange, setOrder, setSearch,
  } = useAccountFilters()

  return (
    <PanelShell>
      <AccountFilters
        minAutomation={minAutomation}
        minCoordination={minCoordination}
        platform={platform}
        sort={sort}
        order={order}
        search={search}
        onMinAutomationChange={setMinAutomation}
        onMinCoordinationChange={setMinCoordination}
        onPlatformChange={setPlatform}
        onSortChange={handleSortChange}
        onOrderChange={setOrder}
        onSearchChange={setSearch}
      />
    </PanelShell>
  )
}

function EmptyState() {
  const { resetFilters } = useAccountFilters()
  return (
    <div className="flex flex-col items-center justify-center py-20 px-4">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-800 ring-1 ring-gray-700">
        <svg className="h-7 w-7 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-1.06M18.75 6.75a3 3 0 11-6 0 3 3 0 016 0zm-2.25 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM12 12.75a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      </div>
      <p className="text-sm font-semibold text-gray-200">No accounts found</p>
      <p className="mt-1.5 text-xs text-gray-500 text-center max-w-xs">
        No accounts match the current filter criteria. Try adjusting the score thresholds or platform selection.
      </p>
      <button
        onClick={resetFilters}
        className="mt-4 rounded-lg border border-gray-700 bg-gray-800 px-4 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
      >
        Reset filters
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Header stats badges
// ---------------------------------------------------------------------------

function AccountStatsBadges() {
  const { accounts, totalAccounts, isLoading } = useAccountFilters()

  if (isLoading) return null

  return (
    <>
      <div className="rounded border border-gray-800 bg-gray-900/60 px-2 py-0.5 text-center">
        <span className="font-mono text-xs font-bold text-white">{totalAccounts.toLocaleString()}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-gray-500">total</span>
      </div>
      <div className="rounded border border-gray-800 bg-gray-900/60 px-2 py-0.5 text-center">
        <span className="font-mono text-xs font-bold text-cyan-400">{accounts.length}</span>
        <span className="ml-1 text-[9px] uppercase tracking-wider text-gray-500">showing</span>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Header action buttons
// ---------------------------------------------------------------------------

function AccountActionButtons() {
  const { accounts, isLoading } = useAccountFilters()

  const handleExport = useCallback(() => {
    const headers = ['Pseudonym', 'Platform', 'Automation Score', 'Coordination Score', 'Bot Score', 'Observations', 'First Seen', 'Last Seen']
    const rows = accounts.map(a => [
      a.pseudonym ?? a.platform_author_id,
      a.platform,
      a.automation_score,
      a.coordination_score,
      a.bot_score,
      a.observation_count,
      a.first_seen_at,
      a.last_seen_at,
    ])
    exportToCsv('accounts.csv', headers, rows)
  }, [accounts])

  if (isLoading || accounts.length === 0) return null

  return (
    <button
      onClick={handleExport}
      className="flex items-center gap-1 rounded border border-gray-700 bg-gray-800/60 px-2 py-0.5 text-[10px] font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
    >
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
      </svg>
      Export
    </button>
  )
}

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'account-table': () => <AccountTablePanel />,
  'account-scatter-plot': () => <AccountScatterPlotPanel />,
  'score-heatmap': () => <ScoreHeatmapPanel />,
  'account-filters': () => <AccountFiltersPanel />,
}

// ---------------------------------------------------------------------------
// Inner page (needs Suspense boundary for useSearchParams)
// ---------------------------------------------------------------------------

function AccountsPageInner() {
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
      <div className="flex h-screen items-center justify-center bg-gray-950">
        <div className="flex items-center gap-3 text-sm text-gray-500">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  const accountsConfig: WorkspaceConfig = {
    pageId: 'accounts',
    title: 'Account Explorer',
    subtitle: 'Monitor and investigate detected accounts across platforms',
    components: panelComponents,
    panels: ACCOUNTS_PANELS,
    presets: ACCOUNTS_PRESETS,
    buildPreset: buildAccountsPreset,
    defaultPreset: 'explorer',
    stats: <AccountStatsBadges />,
    actions: <AccountActionButtons />,
  }

  return <Workspace config={accountsConfig} />
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function AccountsPage() {
  return (
    <Suspense fallback={<div className="p-6"><LoadingSkeleton count={4} className="h-20" /></div>}>
      <AccountFilterProvider>
        <AccountsPageInner />
      </AccountFilterProvider>
    </Suspense>
  )
}
