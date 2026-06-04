'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useCampaignDetailContext } from '@/features/campaigns/campaign-detail-context';
import { BotScoreBreakdownPanel } from '@/features/campaigns/bot-score-breakdown-panel';

export function CampaignBotScorePanelWrapper(_props: IDockviewPanelProps) {
  const { botScoreData } = useCampaignDetailContext();
  return (
    <PanelShell>
      <BotScoreBreakdownPanel data={botScoreData} />
    </PanelShell>
  );
}
