'use client'

import { useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook'
import type { AccountScoreUpdatedPayload } from '@/shared/types/socket.types'
import dynamic from 'next/dynamic'
import { useAccountDetail } from '@/features/accounts/hooks/useAccounts'
import { AccountThreatProfile } from '@/features/accounts/AccountThreatProfile'
import { AccountScoreCard } from '@/features/accounts/AccountScoreCard'
import { ScoreHistoryChart } from '@/features/accounts/ScoreHistoryChart'
import { PostingPatternChart } from '@/features/accounts/PostingPatternChart'
import { AccountObservationTimeline } from '@/features/accounts/AccountObservationTimeline'
import { AccountCampaignList } from '@/features/accounts/AccountCampaignList'
import { AccountEdgeList } from '@/features/accounts/AccountEdgeList'
import { AccountEntityPanel } from '@/features/accounts/AccountEntityPanel'
import { AccountActivityCalendar } from '@/features/accounts/AccountActivityCalendar'
import { RoleGate } from '@/shared/components/RoleGate'

const AccountNetworkMini = dynamic(
  () => import('@/features/accounts/AccountNetworkMini').then((m) => m.AccountNetworkMini),
  { ssr: false },
)

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { data: account, isLoading, isError, refetch } = useAccountDetail(id)
  const queryClient = useQueryClient()

  useSocketRoom(`account:${id}`)

  const handleScoreUpdate = useCallback(
    (payload: AccountScoreUpdatedPayload) => {
      if (payload.platform_author_id === id) {
        queryClient.invalidateQueries({ queryKey: ['account', id] })
        queryClient.invalidateQueries({ queryKey: ['account', id, 'score-history'] })
      }
    },
    [id, queryClient],
  )

  useSocketEvent('score_update', handleScoreUpdate)

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-48 animate-pulse rounded-xl bg-gray-800/50" />
        ))}
      </div>
    )
  }

  if (isError || !account) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-900/30">
            <svg className="h-6 w-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <p className="text-sm text-red-400">Account not found or failed to load.</p>
          <div className="mt-3 flex justify-center gap-3">
            <button
              onClick={() => refetch()}
              className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
            >
              Retry
            </button>
            <button
              onClick={() => router.push('/accounts')}
              className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
            >
              Back to Explorer
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6">
      {/* Breadcrumb / Back */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => router.push('/accounts')}
          className="group flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-300"
        >
          <svg className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Account Explorer
        </button>
        <span className="text-gray-700">/</span>
        <span className="font-mono text-sm text-gray-400">
          {id.length > 14 ? `${id.slice(0, 8)}\u2026${id.slice(-4)}` : id}
        </span>
      </div>

      {/* Activity heatmap */}
      <AccountActivityCalendar
        firstSeenAt={account.first_seen_at}
        lastSeenAt={account.last_seen_at}
        observationCount={account.observation_count ?? 0}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left column - Score + History */}
        <div className="space-y-6 xl:col-span-5">
          <AccountThreatProfile account={account} />
          <AccountScoreCard account={account} />
          <ScoreHistoryChart accountId={id} />
          <PostingPatternChart accountId={id} />
        </div>

        {/* Right column - Intel */}
        <div className="space-y-6 xl:col-span-7">
          <RoleGate allowed={['analyst', 'guardian', 'staff']}>
            <AccountCampaignList accountId={id} />
            <AccountObservationTimeline accountId={id} />
            <AccountEdgeList accountId={id} />
            <AccountEntityPanel accountId={id} />
            <AccountNetworkMini
              accountId={id}
              automationScore={account.automation_score ?? 0}
              coordinationScore={account.coordination_score ?? 0}
            />
          </RoleGate>
        </div>
      </div>
    </div>
  )
}
