'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountEdgeList } from '@/features/accounts/AccountEdgeList';

export function AccountEdgeListPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountEdgeList accountId={accountId} />
    </PanelShell>
  );
}
