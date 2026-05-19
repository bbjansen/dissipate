'use client'

import dynamic from 'next/dynamic'
import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext'

const CoordinationNetworkGraph = dynamic(
  () => import('@/features/network/CoordinationNetworkGraph').then((m) => m.CoordinationNetworkGraph),
  { ssr: false },
)

export function CampaignNetworkPanelWrapper(_props: IDockviewPanelProps) {
  const { graphData } = useCampaignDetailContext()

  if (!graphData) {
    return (
      <PanelShell>
        <div className="flex h-full items-center justify-center text-xs text-content-muted">
          Loading graph...
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <CoordinationNetworkGraph dto={graphData} />
    </PanelShell>
  )
}
