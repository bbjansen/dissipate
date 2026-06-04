'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { CampaignSummaryPanel } from '@/features/campaigns/CampaignSummaryPanel';

export function CampaignSummaryPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignSummaryPanel campaign={campaign} />
    </PanelShell>
  );
}
