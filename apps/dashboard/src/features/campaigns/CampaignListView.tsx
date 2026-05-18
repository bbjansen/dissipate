'use client'

import { useCampaignList } from './CampaignListView.hook'
import { CampaignListFilters } from './CampaignListFilters'
import { CampaignListRow } from './CampaignListRow'

export default function CampaignListView() {
  const { campaigns, isLoading, isError } = useCampaignList()

  if (isLoading) {
    return (
      <div data-testid="campaigns-loading" className="space-y-3 p-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg bg-gray-800" />
        ))}
      </div>
    )
  }

  if (isError) {
    return (
      <div className="p-6 text-center text-red-400">
        Failed to load campaigns. Please refresh.
      </div>
    )
  }

  return (
    <div className="space-y-4 p-6">
      <h1 className="text-xl font-bold text-white">Campaigns</h1>
      <CampaignListFilters />
      <div className="space-y-2">
        {campaigns.length === 0 && (
          <p className="text-gray-400 text-sm">No campaigns match your filters.</p>
        )}
        {campaigns.map(c => <CampaignListRow key={c.id} campaign={c} />)}
      </div>
    </div>
  )
}
