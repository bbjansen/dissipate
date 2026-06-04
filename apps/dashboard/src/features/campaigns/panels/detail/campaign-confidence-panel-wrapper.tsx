'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { ConfidenceTrendChart } from '@/features/campaigns/confidence-trend-chart';

export function CampaignConfidencePanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, timelineData } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <ConfidenceTrendChart campaign={campaign} timelineData={timelineData} />
    </PanelShell>
  );
}
