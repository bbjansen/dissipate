'use client'

import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { useAccountCampaigns } from './hooks/useAccounts'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

interface Props {
  accountId: string
}

const STATUS_STYLE: Record<string, { bg: string; text: string }> = {
  candidate:     { bg: 'bg-gray-800/60',    text: 'text-gray-400' },
  detected:      { bg: 'bg-blue-900/40',    text: 'text-blue-300' },
  under_review:  { bg: 'bg-amber-900/40',   text: 'text-amber-300' },
  confirmed:     { bg: 'bg-red-900/40',      text: 'text-red-300' },
  disputed:      { bg: 'bg-orange-900/40',   text: 'text-orange-300' },
  superseded:    { bg: 'bg-purple-900/40',   text: 'text-purple-300' },
  retracted:     { bg: 'bg-gray-700/40',     text: 'text-gray-400' },
  archived:      { bg: 'bg-gray-700/40',     text: 'text-gray-500' },
}

function threatDotColor(score: number): string {
  if (score >= 0.8) return 'bg-red-400'
  if (score >= 0.6) return 'bg-amber-400'
  if (score >= 0.3) return 'bg-yellow-400'
  return 'bg-emerald-400'
}

function scoreTextColor(score: number): string {
  if (score >= 0.8) return 'text-red-400'
  if (score >= 0.6) return 'text-amber-400'
  if (score >= 0.3) return 'text-yellow-400'
  return 'text-emerald-400'
}

export function AccountCampaignList({ accountId }: Props) {
  const router = useRouter()
  const { data: campaigns, isLoading, isError, refetch } = useAccountCampaigns(accountId)

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-400">Campaign Membership</h3>
        <LoadingSkeleton count={2} className="h-20" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5 text-center">
        <p className="text-sm text-red-400">Failed to load campaigns.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    )
  }

  const list = campaigns ?? []

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5">
      <div className="mb-4 flex items-center gap-2">
        <svg className="h-4 w-4 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">Campaign Membership</h3>
        {list.length > 0 && (
          <span className="rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-medium text-gray-500">
            {list.length}
          </span>
        )}
      </div>

      {list.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-600">Not associated with any campaigns</p>
      ) : (
        <div className="space-y-2">
          {list.map((campaign) => {
            const statusStyle = STATUS_STYLE[campaign.status] ?? STATUS_STYLE.candidate

            return (
              <button
                key={campaign.campaign_id}
                onClick={() => router.push(`/campaigns/${campaign.campaign_id}`)}
                className="w-full rounded-lg border border-transparent bg-gray-800/30 p-3 text-left transition-all hover:border-gray-700/50 hover:bg-gray-800/50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">
                      {campaign.name ?? campaign.slug ?? `Campaign ${campaign.campaign_id.slice(0, 8)}`}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium', statusStyle.bg, statusStyle.text)}>
                        {campaign.status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] text-gray-600">
                        {campaign.account_count} accounts
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-1.5">
                    <span className={clsx('h-2 w-2 rounded-full', threatDotColor(campaign.coordination_score))} />
                    <span className={clsx('font-mono text-xs font-semibold', scoreTextColor(campaign.coordination_score))}>
                      {campaign.coordination_score.toFixed(2)}
                    </span>
                  </div>
                </div>
                <div className="mt-1 text-[10px] text-gray-600">
                  Member
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
