'use client'
import { useParams, useRouter } from 'next/navigation'
import { useState } from 'react'
import { useCampaignDetail } from './CampaignDetailView.hook'
import { CampaignSummaryPanel } from './CampaignSummaryPanel'
import { CampaignEvidenceFeed } from './CampaignEvidenceFeed'
import { CampaignTimelinePanel } from './CampaignTimelinePanel'
import { CoordinationNetworkGraph } from '@/features/network/CoordinationNetworkGraph'
import { GuardianWorkflowPanel } from '@/features/guardian/GuardianWorkflowPanel'
import { AnalystReviewPanel } from '@/features/review/AnalystReviewPanel'
import { useAuth } from '@/shared/hooks/useAuth.hook'

export default function CampaignDetailView() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { campaign, isLoading, isError, timelineData, graphData } = useCampaignDetail(id)
  const { data: authUser } = useAuth()
  const [selectedNode, setSelectedNode] = useState<string | null>(null)

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-40 animate-pulse rounded-lg bg-gray-800" />
        ))}
      </div>
    )
  }

  if (isError || !campaign) {
    return <div className="p-6 text-red-400">Campaign not found or access denied.</div>
  }

  const isGuardian = (authUser?.role === 'guardian' || authUser?.role === 'staff')

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center gap-3">
        <button
          onClick={() => router.push('/campaigns')}
          className="text-sm text-gray-400 hover:text-white"
        >
          &larr; Campaigns
        </button>
        <h1 className="text-lg font-bold text-white">{campaign.name}</h1>
        {campaign.dsar_flagged && (
          <span className="inline-flex items-center rounded-full bg-yellow-900 px-2.5 py-0.5 text-xs font-semibold text-yellow-300">
            DSAR
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <CampaignSummaryPanel campaign={campaign} />
      <CampaignTimelinePanel
        data={timelineData}
        peakActivity={campaign.peak_activity}
        firstObserved={campaign.first_observed_at}
        lastObserved={campaign.last_observed_at}
      />
      <CampaignEvidenceFeed campaignId={id} />
      <CoordinationNetworkGraph
        dto={graphData}
        onNodeSelect={setSelectedNode}
      />
      {isGuardian ? (
        <GuardianWorkflowPanel
          campaign={campaign}
          userTrustScore={authUser?.trust_score ?? 0}
        />
      ) : (
        <AnalystReviewPanel
          campaign={campaign}
          userTrustScore={authUser?.trust_score ?? 0}
        />
      )}
      </div>
    </div>
  )
}
