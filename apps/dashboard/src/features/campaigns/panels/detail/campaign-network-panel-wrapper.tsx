'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';

import { CoordinationNetworkGraph } from '@/features/network/coordination-network-graph';

export function CampaignNetworkPanelWrapper(_props: IDockviewPanelProps) {
  const { graphData } = useCampaignDetailContext();

  if (!graphData) {
    return (
      <PanelShell>
        <div className="flex h-full items-center justify-center text-xs text-content-muted">
          Loading graph...
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell>
      <CoordinationNetworkGraph dto={graphData} />
    </PanelShell>
  );
}
