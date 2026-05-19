'use client'

import { Suspense, useState, useCallback, useMemo, useDeferredValue } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useAccountList } from '@/features/accounts/hooks/useAccounts'
import { AccountTable } from '@/features/accounts/AccountTable'
import { AccountScatterPlot } from '@/features/accounts/AccountScatterPlot'
import { ScoreHeatmap } from '@/features/accounts/ScoreHeatmap'
import { AccountFilters } from '@/features/accounts/AccountFilters'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'
import { exportToCsv } from '@/shared/utils/export'

function AccountsPageInner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const idsParam = searchParams.get('ids')
  const filterIds = useMemo(() => {
    if (!idsParam) return null
    const ids = idsParam.split(',').map((id) => id.trim()).filter(Boolean)
    return ids.length > 0 ? new Set(ids) : null
  }, [idsParam])

  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('coordination_score')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [minAutomation, setMinAutomation] = useState(0)
  const [minCoordination, setMinCoordination] = useState(0)
  const [platform, setPlatform] = useState('')
  const [viewMode, setViewMode] = useState<'table' | 'scatter'>('table')
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)

  // When filtering by IDs from the network graph, fetch a wider page to capture them all
  const fetchLimit = filterIds ? Math.max(200, filterIds.size * 2) : 20

  const { data, isLoading, isError, refetch } = useAccountList({
    sort,
    order,
    page,
    limit: fetchLimit,
    min_automation_score: minAutomation,
    min_coordination_score: minCoordination,
    platform: platform || undefined,
    q: deferredSearch.trim() || undefined,
  })

  // Fetch a wider population for the scatter view so all quadrants are populated
  const { data: scatterData, isLoading: scatterLoading } = useAccountList({
    sort: 'coordination_score',
    order: 'desc',
    page: 1,
    limit: 500,
    platform: platform || undefined,
  })

  const rawAccounts = data?.data ?? []
  const accounts = useMemo(() => {
    let filtered = rawAccounts
    // Apply client-side ID filtering from network graph selection
    if (filterIds) {
      filtered = filtered.filter((a) => {
        const authorId = a.platform_author_id ?? ''
        return filterIds.has(authorId)
      })
    }
    if (!search.trim()) return filtered
    const term = search.trim().toLowerCase()
    return filtered.filter((a) => {
      const pseudonym = (a.pseudonym ?? '').toLowerCase()
      const authorId = (a.platform_author_id ?? '').toLowerCase()
      return pseudonym.includes(term) || authorId.includes(term)
    })
  }, [rawAccounts, search, filterIds])

  const handleClearIdFilter = useCallback(() => {
    router.push('/accounts')
  }, [router])
  const totalPages = data?.meta ? Math.ceil(data.meta.total / data.meta.limit) : 1
  const totalAccounts = data?.meta?.total ?? 0

  function handleSortChange(col: string) {
    if (col === sort) {
      setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSort(col)
      setOrder('desc')
    }
    setPage(1)
  }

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

  if (isError) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-900/30">
            <svg className="h-6 w-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <p className="text-sm text-red-400">Failed to load accounts.</p>
          <button
            onClick={() => refetch()}
            className="mt-3 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6">
      {/* Network graph selection filter banner */}
      {filterIds && (
        <div className="flex items-center gap-3 rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-4 py-2.5">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-cyan-400">
            <circle cx="6" cy="6" r="2.5" />
            <circle cx="18" cy="6" r="2.5" />
            <circle cx="12" cy="18" r="2.5" />
            <line x1="8.2" y1="7" x2="10.5" y2="16" />
            <line x1="15.8" y1="7" x2="13.5" y2="16" />
            <line x1="8.5" y1="6" x2="15.5" y2="6" />
          </svg>
          <span className="text-xs text-cyan-300">
            Showing <strong>{filterIds.size}</strong> account{filterIds.size !== 1 ? 's' : ''} selected from the network graph
          </span>
          <button
            onClick={handleClearIdFilter}
            className="ml-auto flex items-center gap-1 rounded-md border border-gray-700/50 px-2.5 py-1 text-[11px] text-gray-400 transition-colors hover:bg-gray-800 hover:text-gray-200"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M2 2l6 6M8 2l-6 6" />
            </svg>
            Clear filter
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Account Explorer</h1>
          <p className="mt-1 text-sm text-gray-500">
            Monitor and investigate detected accounts across platforms
          </p>
        </div>
        {!isLoading && (
          <div className="flex items-center gap-3">
            {/* View mode toggle */}
            <div className="flex rounded-lg border border-gray-700 bg-gray-800/60 p-0.5">
              <button
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                  viewMode === 'table'
                    ? 'bg-gray-700 text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-300'
                }`}
                aria-label="Table view"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0112 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125m19.5 0v1.5c0 .621-.504 1.125-1.125 1.125M2.25 5.625v1.5c0 .621.504 1.125 1.125 1.125m0 0h17.25m-17.25 0h7.5c.621 0 1.125.504 1.125 1.125M3.375 8.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m17.25-3.75h-7.5c-.621 0-1.125.504-1.125 1.125m8.625-1.125c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125M12 10.875v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 10.875c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125M12 12h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125M20.625 12c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5M12 14.625v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 14.625c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125m0 0v1.5c0 .621-.504 1.125-1.125 1.125" />
                </svg>
                Table
              </button>
              <button
                onClick={() => setViewMode('scatter')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                  viewMode === 'scatter'
                    ? 'bg-gray-700 text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-300'
                }`}
                aria-label="Scatter plot view"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5m.75-9l3-3 2.148 2.148A12.061 12.061 0 0116.5 7.605" />
                </svg>
                Scatter
              </button>
            </div>

            <div className="rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-1.5 text-center">
              <span className="block font-mono text-lg font-bold text-white">{totalAccounts.toLocaleString()}</span>
              <span className="text-[10px] uppercase tracking-wider text-gray-500">Total Accounts</span>
            </div>
            <div className="rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-1.5 text-center">
              <span className="block font-mono text-lg font-bold text-cyan-400">{accounts.length}</span>
              <span className="text-[10px] uppercase tracking-wider text-gray-500">Showing</span>
            </div>
            {accounts.length > 0 && (
              <button
                onClick={handleExport}
                className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                Export
              </button>
            )}
          </div>
        )}
      </div>

      <AccountFilters
        minAutomation={minAutomation}
        minCoordination={minCoordination}
        platform={platform}
        sort={sort}
        order={order}
        search={search}
        onMinAutomationChange={(v) => { setMinAutomation(v); setPage(1) }}
        onMinCoordinationChange={(v) => { setMinCoordination(v); setPage(1) }}
        onPlatformChange={(v) => { setPlatform(v); setPage(1) }}
        onSortChange={handleSortChange}
        onOrderChange={(v) => { setOrder(v); setPage(1) }}
        onSearchChange={(v) => { setSearch(v); setPage(1) }}
      />

      {isLoading ? (
        <div className="space-y-6">
          <LoadingSkeleton count={1} className="h-80" />
          <LoadingSkeleton count={8} className="h-12" />
        </div>
      ) : viewMode === 'scatter' ? (
        scatterLoading ? (
          <LoadingSkeleton count={1} className="h-[420px]" />
        ) : (
          <AccountScatterPlot accounts={scatterData?.data ?? accounts} />
        )
      ) : accounts.length === 0 ? (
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
            onClick={() => { setMinAutomation(0); setMinCoordination(0); setPlatform(''); setSearch(''); setPage(1) }}
            className="mt-4 rounded-lg border border-gray-700 bg-gray-800 px-4 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          <ScoreHeatmap accounts={accounts} />

          <AccountTable
            accounts={accounts}
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            sort={sort}
            order={order}
            onSortChange={handleSortChange}
          />
        </>
      )}
    </div>
  )
}

export default function AccountsPage() {
  return (
    <Suspense fallback={<div className="p-6"><LoadingSkeleton count={4} className="h-20" /></div>}>
      <AccountsPageInner />
    </Suspense>
  )
}
