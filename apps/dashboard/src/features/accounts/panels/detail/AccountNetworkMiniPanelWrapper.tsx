'use client';

import { AccountNetworkMini } from '@/features/accounts/AccountNetworkMini';
import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';

export function AccountNetworkMiniPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId, account } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountNetworkMini
        accountId={accountId}
        automationScore={account?.automation_score ?? 0}
        coordinationScore={account?.coordination_score ?? 0}
      />
    </PanelShell>
  );
}
