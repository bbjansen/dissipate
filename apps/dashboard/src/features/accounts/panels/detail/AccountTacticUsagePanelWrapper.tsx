'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { TacticUsageChart } from '@/features/accounts/TacticUsageChart';

export function AccountTacticUsagePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <TacticUsageChart accountId={accountId} />
    </PanelShell>
  );
}
