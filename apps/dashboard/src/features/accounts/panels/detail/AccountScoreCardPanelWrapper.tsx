'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountScoreCard } from '@/features/accounts/AccountScoreCard';

export function AccountScoreCardPanelWrapper(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <AccountScoreCard account={account} />
    </PanelShell>
  );
}
