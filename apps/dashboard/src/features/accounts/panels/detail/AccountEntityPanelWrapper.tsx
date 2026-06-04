'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountEntityPanel } from '@/features/accounts/AccountEntityPanel';

export function AccountEntityPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountEntityPanel accountId={accountId} />
    </PanelShell>
  );
}
