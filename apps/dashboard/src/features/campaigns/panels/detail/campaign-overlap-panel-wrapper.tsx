'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { CampaignOverlapChart } from '@/features/campaigns/campaign-overlap-chart';

export function CampaignOverlapPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, relatedCampaigns } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignOverlapChart currentCampaign={campaign} relatedCampaigns={relatedCampaigns} />
    </PanelShell>
  );
}
