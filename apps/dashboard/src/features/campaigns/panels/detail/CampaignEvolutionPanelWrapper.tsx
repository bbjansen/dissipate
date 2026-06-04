'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { CampaignEvolutionTimeline } from '@/features/campaigns/CampaignEvolutionTimeline';

export function CampaignEvolutionPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignEvolutionTimeline campaign={campaign} />
    </PanelShell>
  );
}
