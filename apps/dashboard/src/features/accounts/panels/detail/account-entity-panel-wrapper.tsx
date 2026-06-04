'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountEntityPanel } from '@/features/accounts/account-entity-panel';

export function AccountEntityPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountEntityPanel accountId={accountId} />
    </PanelShell>
  );
}
