'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { CampaignEvidenceFeed } from '@/features/campaigns/CampaignEvidenceFeed';

export function CampaignEvidencePanelWrapper(_props: IDockviewPanelProps) {
  const { campaignId } = useCampaignDetailContext();
  return (
    <PanelShell>
      <CampaignEvidenceFeed campaignId={campaignId} />
    </PanelShell>
  );
}
