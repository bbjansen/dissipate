'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountThreatProfile } from '@/features/accounts/account-threat-profile';

export function AccountThreatProfilePanelWrapper(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <AccountThreatProfile account={account} />
    </PanelShell>
  );
}
