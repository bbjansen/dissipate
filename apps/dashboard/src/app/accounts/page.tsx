'use client'

import { useState } from 'react'
import { useAccountList } from '@/features/accounts/hooks/useAccounts'
import { AccountTable } from '@/features/accounts/AccountTable'
import { ScoreHeatmap } from '@/features/accounts/ScoreHeatmap'
import { AccountFilters } from '@/features/accounts/AccountFilters'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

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

  function handleSortChange(col: string) {
    if (col === sort) {
      setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSort(col)
      setOrder('desc')
    }
    setPage(1)
  }

  if (isError) {
    return (
      <div className="p-6 text-center">
        <p className="text-red-400">Failed to load accounts.</p>
        <button
          onClick={() => refetch()}
          className="mt-3 rounded bg-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-gray-600"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-xl font-bold text-white">Account Explorer</h1>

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
          <LoadingSkeleton count={1} className="h-72" />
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
