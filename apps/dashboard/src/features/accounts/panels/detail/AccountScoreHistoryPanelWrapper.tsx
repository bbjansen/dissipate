'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { ScoreHistoryChart } from '@/features/accounts/ScoreHistoryChart';

export function AccountScoreHistoryPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <ScoreHistoryChart accountId={accountId} />
    </PanelShell>
  );
}
