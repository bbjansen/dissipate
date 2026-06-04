'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';

import { CoordinationNetworkGraph } from '@/features/network/CoordinationNetworkGraph';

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
