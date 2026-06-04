'use client';

import { AccountNetworkMini } from '@/features/accounts/account-network-mini';
import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';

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
