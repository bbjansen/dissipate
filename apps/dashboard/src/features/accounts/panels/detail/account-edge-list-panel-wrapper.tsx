'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountEdgeList } from '@/features/accounts/account-edge-list';

export function AccountEdgeListPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountEdgeList accountId={accountId} />
    </PanelShell>
  );
}
