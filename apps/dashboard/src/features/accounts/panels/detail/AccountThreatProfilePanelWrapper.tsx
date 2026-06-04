'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountThreatProfile } from '@/features/accounts/AccountThreatProfile';

export function AccountThreatProfilePanelWrapper(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <AccountThreatProfile account={account} />
    </PanelShell>
  );
}
