'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { CampaignSummaryPanel } from '@/features/campaigns/campaign-summary-panel';

export function CampaignSummaryPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignSummaryPanel campaign={campaign} />
    </PanelShell>
  );
}
