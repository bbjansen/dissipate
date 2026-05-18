'use client'

import { useState, useCallback } from 'react'
import { useAccountList } from '@/features/accounts/hooks/useAccounts'
import { AccountTable } from '@/features/accounts/AccountTable'
import { ScoreHeatmap } from '@/features/accounts/ScoreHeatmap'
import { AccountFilters } from '@/features/accounts/AccountFilters'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'
import { exportToCsv } from '@/shared/utils/export'

export default function AccountsPage() {
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('coordination_score')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [minAutomation, setMinAutomation] = useState(0)
  const [minCoordination, setMinCoordination] = useState(0)
  const [platform, setPlatform] = useState('')

  const { data, isLoading, isError, refetch } = useAccountList({
    sort,
    order,
    page,
    limit: 20,
    min_automation_score: minAutomation,
    min_coordination_score: minCoordination,
    platform: platform || undefined,
  })

  const accounts = data?.data ?? []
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
        onMinAutomationChange={(v) => { setMinAutomation(v); setPage(1) }}
        onMinCoordinationChange={(v) => { setMinCoordination(v); setPage(1) }}
        onPlatformChange={(v) => { setPlatform(v); setPage(1) }}
        onSortChange={handleSortChange}
      />

      {isLoading ? (
        <div className="space-y-6">
          <LoadingSkeleton count={1} className="h-80" />
          <LoadingSkeleton count={8} className="h-12" />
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
