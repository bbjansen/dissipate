'use client'

import { useRouter } from 'next/navigation'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { ConfidenceBar } from '@/shared/components/ConfidenceBar'
import type { CampaignListItemDto } from './campaign.types'

interface Props { campaign: CampaignListItemDto }

export function CampaignListRow({ campaign }: Props) {
  const router = useRouter()
  const displayName = campaign.name ?? `Campaign ${campaign.slug}`
  return (
    <button
      aria-label={displayName}
      onClick={() => router.push(`/campaigns/${campaign.campaign_id}`)}
      className="w-full rounded-lg bg-gray-900 px-4 py-3 text-left hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="font-medium text-white">{displayName}</span>
        <StatusBadge status={campaign.status} />
      </div>
      <div className="mt-1 flex items-center gap-4 text-sm text-gray-400">
        <ConfidenceBar value={campaign.coordination_score} />
        <span>{campaign.platforms.join(', ') || 'unknown'}</span>
        <span>{(campaign.account_count ?? 0).toLocaleString()} accounts</span>
        <span>{(campaign.observation_count ?? 0).toLocaleString()} obs</span>
      </div>
    </button>
  )
}
