'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountCoordinationNetwork } from '@/features/accounts/AccountCoordinationNetwork';

export function AccountCoordinationNetworkPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountCoordinationNetwork accountId={accountId} />
    </PanelShell>
  );
}
