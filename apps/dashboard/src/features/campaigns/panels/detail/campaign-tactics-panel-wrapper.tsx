'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { TacticMappingPanel } from '@/features/campaigns/tactic-mapping-panel';

export function CampaignTacticsPanelWrapper(_props: IDockviewPanelProps) {
  const { campaign } = useCampaignDetailContext();
  if (!campaign) return null;
  return (
    <PanelShell>
      <TacticMappingPanel campaign={campaign} />
    </PanelShell>
  );
}
