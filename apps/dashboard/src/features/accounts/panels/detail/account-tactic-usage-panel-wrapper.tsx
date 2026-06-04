'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { TacticUsageChart } from '@/features/accounts/tactic-usage-chart';

export function AccountTacticUsagePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <TacticUsageChart accountId={accountId} />
    </PanelShell>
  );
}
