'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { IOCPanel } from '@/features/campaigns/IOCPanel';

export function CampaignIOCPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, campaignId } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <IOCPanel campaign={campaign} campaignId={campaignId} />
    </PanelShell>
  );
}
