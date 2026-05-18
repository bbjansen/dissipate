'use client'

import { useCallback } from 'react'
import { useCampaignList } from './CampaignListView.hook'
import { CampaignListFilters } from './CampaignListFilters'
import { CampaignListRow } from './CampaignListRow'
import { exportToCsv } from '@/shared/utils/export'

export default function CampaignListView() {
  const { campaigns, isLoading, isError } = useCampaignList()

  const handleExport = useCallback(() => {
    const headers = ['Name', 'Slug', 'Status', 'Coordination Score', 'Platforms', 'Accounts', 'Observations', 'First Activity', 'Last Activity']
    const rows = campaigns.map(c => [
      c.name ?? '',
      c.slug,
      c.status,
      c.coordination_score,
      c.platforms.join('; '),
      c.account_count,
      c.observation_count ?? '',
      c.first_activity_at,
      c.last_activity_at,
    ])
    exportToCsv('campaigns.csv', headers, rows)
  }, [campaigns])

  if (isLoading) {
    return (
      <div data-testid="campaigns-loading" className="space-y-3 p-6">
        {/* Skeleton header */}
        <div className="flex items-center justify-between">
          <div className="h-7 w-40 animate-pulse rounded bg-gray-800" />
          <div className="h-5 w-24 animate-pulse rounded bg-gray-800" />
        </div>
        {/* Skeleton filters */}
        <div className="h-28 animate-pulse rounded-lg bg-gray-800/50" />
        {/* Skeleton rows */}
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex animate-pulse items-center gap-4 rounded-lg border-l-4 border-l-gray-700 bg-gray-900/50 px-4 py-4"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div className="flex-1 space-y-2">
              <div className="h-4 w-48 rounded bg-gray-800" />
              <div className="h-3 w-72 rounded bg-gray-800/60" />
            </div>
            <div className="h-6 w-16 rounded bg-gray-800" />
          </div>
        ))}
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <div className="mb-4 rounded-full bg-red-500/10 p-4">
          <svg className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
        </div>
        <p className="text-lg font-medium text-white">Unable to load campaigns</p>
        <p className="mt-1 text-sm text-gray-400">
          There was a problem fetching campaign data. Please check your connection and try again.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 rounded-md border border-gray-700 px-4 py-2 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:text-white"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Campaigns</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            {campaigns.length > 0
              ? `${campaigns.length} campaign${campaigns.length !== 1 ? 's' : ''} detected`
              : 'Monitoring for coordinated inauthentic behavior'
            }
          </p>
        </div>
        {campaigns.length > 0 && (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3 text-xs text-gray-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-red-500" />
                High threat
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Medium
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-green-500" />
                Low
              </span>
            </div>
            <button
              onClick={handleExport}
              className="flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
              Export
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <CampaignListFilters />

      {/* Campaign list */}
      {campaigns.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-2">
          {campaigns.map(c => (
            <CampaignListRow key={c.campaign_id} campaign={c} />
          ))}
        </div>
      )}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-800 px-8 py-16 text-center">
      <div className="mb-4 rounded-full bg-gray-800/50 p-5">
        <svg
          className="h-10 w-10 text-gray-600"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
          />
        </svg>
      </div>
      <p className="text-lg font-medium text-gray-300">No campaigns detected</p>
      <p className="mt-2 max-w-sm text-sm text-gray-500">
        The detection engine is actively monitoring for coordinated inauthentic behavior
        across connected platforms. Campaigns will appear here when suspicious coordination
        patterns are identified.
      </p>
      <div className="mt-6 flex items-center gap-2 text-xs text-gray-600">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-500" />
        </span>
        Detection engine active
      </div>
    </div>
  )
}
