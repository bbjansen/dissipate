'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { CampaignEvidenceFeed } from '@/features/campaigns/campaign-evidence-feed';

export function CampaignEvidencePanelWrapper(_props: IDockviewPanelProps) {
  const { campaignId } = useCampaignDetailContext();
  return (
    <PanelShell>
      <CampaignEvidenceFeed campaignId={campaignId} />
    </PanelShell>
  );
}
