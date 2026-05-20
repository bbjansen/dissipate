'use client'

import { useMemo } from 'react'
import dynamic from 'next/dynamic'
import {
  type WorkspaceConfig,
} from '@/shared/components/DockviewWorkspace'
import { WorkspaceLoadingFallback } from '@/shared/components/WorkspaceLoadingFallback'
import {
  useCampaignDetailContext,
} from '@/features/campaigns/CampaignDetailContext'
import { CampaignReportExport } from '@/features/campaigns/CampaignReportExport'
import { StatusBadge } from '@/shared/components/StatusBadge'
import {
  getThreatLevel,
  THREAT_COLORS,
  formatRelativeTime,
} from '@/features/campaigns/campaign.types'
import {
  CAMPAIGN_DETAIL_PANELS,
  CAMPAIGN_DETAIL_PRESETS,
  buildCampaignDetailPreset,
  guestPanels,
} from '@/features/campaigns/campaign-detail.workspace'
import { panelComponents } from './panels/detail'

const DockviewWorkspace = dynamic(
  () => import('@/shared/components/DockviewWorkspace').then(m => m.DockviewWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingFallback /> },
)

// ---------------------------------------------------------------------------
// Header stats
// ---------------------------------------------------------------------------

function CampaignHeaderStats() {
  const { campaign } = useCampaignDetailContext()
  if (!campaign) return null
  const threatLevel = getThreatLevel(campaign.coordination_score)
  const threatColor = THREAT_COLORS[threatLevel]

  return (
    <>
      <StatusBadge status={campaign.status} />
      <span className="h-3 w-px bg-gray-800" />
      <div className="flex items-center gap-1.5">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: threatColor }}
        />
        <span className="text-[10px] font-bold font-mono tabular-nums text-content">
          {Math.round(campaign.coordination_score * 100)}%
        </span>
        <span className="text-[10px] text-content-muted">coordination</span>
      </div>
      <span className="h-3 w-px bg-gray-800" />
      <span className="text-[10px] text-content-muted" title={campaign.last_activity_at}>
        Last active {formatRelativeTime(campaign.last_activity_at)}
      </span>
    </>
  )
}

// ---------------------------------------------------------------------------
// Header actions
// ---------------------------------------------------------------------------

function CampaignHeaderActions() {
  const { campaign, campaignId, relatedCampaigns } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <CampaignReportExport
      campaign={campaign}
      campaignId={campaignId}
      relatedCampaigns={relatedCampaigns}
    />
  )
}

// ---------------------------------------------------------------------------
// Inner workspace (needs context)
// ---------------------------------------------------------------------------

export function CampaignDetailPageInner({ campaignId }: { campaignId: string }) {
  const { campaign, displayName } = useCampaignDetailContext()

  const config = useMemo<WorkspaceConfig>(
    () => ({
      pageId: `campaign-${campaignId}`,
      title: displayName,
      subtitle: campaign?.status,
      backHref: '/campaigns',
      components: panelComponents,
      panels: CAMPAIGN_DETAIL_PANELS,
      presets: CAMPAIGN_DETAIL_PRESETS,
      buildPreset: buildCampaignDetailPreset,
      defaultPreset: 'investigation',
    }),
    [campaignId, displayName, campaign?.status],
  )

  return (
    <DockviewWorkspace
      config={config}
      stats={<CampaignHeaderStats />}
      actions={<CampaignHeaderActions />}
      guestPanels={guestPanels}
    />
  )
}
