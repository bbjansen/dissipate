'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { CampaignSignalsPanel } from '@/features/campaigns/CampaignSignalsPanel';

export function CampaignSignalsPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignSignalsPanel signals={campaign.signal_flags ?? []} />
    </PanelShell>
  );
}
