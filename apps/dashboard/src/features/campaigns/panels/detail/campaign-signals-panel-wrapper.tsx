'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { CampaignSignalsPanel } from '@/features/campaigns/campaign-signals-panel';

export function CampaignSignalsPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignSignalsPanel signals={campaign.signal_flags ?? []} />
    </PanelShell>
  );
}
