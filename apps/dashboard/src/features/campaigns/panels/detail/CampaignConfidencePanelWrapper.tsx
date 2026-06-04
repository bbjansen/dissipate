'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { ConfidenceTrendChart } from '@/features/campaigns/ConfidenceTrendChart';

export function CampaignConfidencePanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, timelineData } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <ConfidenceTrendChart campaign={campaign} timelineData={timelineData} />
    </PanelShell>
  );
}
