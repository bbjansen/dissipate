'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useCampaignDetailContext } from '@/features/campaigns/CampaignDetailContext';
import { BotScoreBreakdownPanel } from '@/features/campaigns/BotScoreBreakdownPanel';

export function CampaignBotScorePanelWrapper(_props: IDockviewPanelProps) {
  const { botScoreData } = useCampaignDetailContext();
  return (
    <PanelShell>
      <BotScoreBreakdownPanel data={botScoreData} />
    </PanelShell>
  );
}
