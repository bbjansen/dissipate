'use client'

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext'
import { CampaignOverlapChart } from '@/features/campaigns/CampaignOverlapChart'

export function CampaignOverlapPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, relatedCampaigns } = useCampaignDetailContext()
  if (!campaign) return null
  return (
    <PanelShell>
      <CampaignOverlapChart
        currentCampaign={campaign}
        relatedCampaigns={relatedCampaigns}
      />
    </PanelShell>
  )
}
