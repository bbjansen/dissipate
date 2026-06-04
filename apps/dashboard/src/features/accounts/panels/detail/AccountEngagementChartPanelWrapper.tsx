'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountEngagementChart } from '@/features/accounts/AccountEngagementChart';

export function AccountEngagementChartPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountEngagementChart accountId={accountId} />
    </PanelShell>
  );
}
