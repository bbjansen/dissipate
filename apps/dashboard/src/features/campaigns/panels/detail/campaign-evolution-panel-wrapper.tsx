'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { CampaignEvolutionTimeline } from '@/features/campaigns/campaign-evolution-timeline';

export function CampaignEvolutionPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <CampaignEvolutionTimeline campaign={campaign} />
    </PanelShell>
  );
}
