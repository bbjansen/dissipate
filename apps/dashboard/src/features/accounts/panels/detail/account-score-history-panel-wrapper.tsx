'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { ScoreHistoryChart } from '@/features/accounts/score-history-chart';

export function AccountScoreHistoryPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <ScoreHistoryChart accountId={accountId} />
    </PanelShell>
  );
}
