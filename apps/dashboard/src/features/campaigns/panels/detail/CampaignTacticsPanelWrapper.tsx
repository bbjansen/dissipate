'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { TacticMappingPanel } from '@/features/campaigns/TacticMappingPanel';

export function CampaignTacticsPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <TacticMappingPanel campaign={campaign} />
    </PanelShell>
  );
}
