'use client'

import { useParams, useRouter } from 'next/navigation'
import { useAccountDetail } from '@/features/accounts/hooks/useAccounts'
import { AccountScoreCard } from '@/features/accounts/AccountScoreCard'
import { ScoreHistoryChart } from '@/features/accounts/ScoreHistoryChart'
import { AccountObservationTimeline } from '@/features/accounts/AccountObservationTimeline'
import { AccountEdgeList } from '@/features/accounts/AccountEdgeList'

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { data: account, isLoading, isError, refetch } = useAccountDetail(id)

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-48 animate-pulse rounded-lg bg-gray-800" />
        ))}
      </div>
    )
  }

  if (isError || !account) {
    return (
      <div className="p-6 text-center">
        <p className="text-red-400">Account not found or failed to load.</p>
        <div className="mt-3 flex justify-center gap-3">
          <button
            onClick={() => refetch()}
            className="rounded bg-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-gray-600"
          >
            Retry
          </button>
          <button
            onClick={() => router.push('/accounts')}
            className="rounded bg-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-gray-600"
          >
            Back to Explorer
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6">
      <button
        onClick={() => router.push('/accounts')}
        className="text-sm text-gray-400 hover:text-white"
      >
        &larr; Back to Account Explorer
      </button>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <AccountScoreCard account={account} />
          <ScoreHistoryChart accountId={id} />
        </div>

        <div className="space-y-6">
          <AccountObservationTimeline accountId={id} />
          <AccountEdgeList accountId={id} />
        </div>
      </div>
    </div>
  )
}
