'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountEngagementChart } from '@/features/accounts/account-engagement-chart';

export function AccountEngagementChartPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountEngagementChart accountId={accountId} />
    </PanelShell>
  );
}
