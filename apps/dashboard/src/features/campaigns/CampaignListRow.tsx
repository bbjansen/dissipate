'use client'

import { useRouter } from 'next/navigation'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { ConfidenceBar } from '@/shared/components/ConfidenceBar'
import type { CampaignListItemDto } from './campaign.types'

interface Props { campaign: CampaignListItemDto }

export function CampaignListRow({ campaign }: Props) {
  const router = useRouter()
  return (
    <button
      aria-label={campaign.name}
      onClick={() => router.push(`/campaigns/${campaign.id}`)}
      className="w-full rounded-lg bg-gray-900 px-4 py-3 text-left hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="font-medium text-white">{campaign.name}</span>
        <div className="flex items-center gap-2">
          {campaign.dsar_flagged && (
            <span className="inline-flex items-center rounded-full bg-yellow-900 px-2 py-0.5 text-xs font-semibold text-yellow-300">
              ⚠️ DSAR
            </span>
          )}
          <StatusBadge status={campaign.status} />
        </div>
      </div>
      <div className="mt-1 flex items-center gap-4 text-sm text-gray-400">
        <ConfidenceBar value={campaign.confidence_score} />
        <span>{campaign.platforms.join(', ')}</span>
        <span>{campaign.account_count.toLocaleString()} accounts</span>
      </div>
    </button>
  )
}
