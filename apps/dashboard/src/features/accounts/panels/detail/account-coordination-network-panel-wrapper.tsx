'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountCoordinationNetwork } from '@/features/accounts/account-coordination-network';

export function AccountCoordinationNetworkPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountCoordinationNetwork accountId={accountId} />
    </PanelShell>
  );
}
