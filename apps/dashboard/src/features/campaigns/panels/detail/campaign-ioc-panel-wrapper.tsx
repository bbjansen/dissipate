'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { IOCPanel } from '@/features/campaigns/ioc-panel';

export function CampaignIOCPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign, campaignId } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <IOCPanel campaign={campaign} campaignId={campaignId} />
    </PanelShell>
  );
}
