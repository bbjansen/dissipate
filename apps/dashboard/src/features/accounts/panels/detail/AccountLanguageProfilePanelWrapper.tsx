'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountLanguageProfile } from '@/features/accounts/AccountLanguageProfile';

export function AccountLanguageProfilePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountLanguageProfile accountId={accountId} />
    </PanelShell>
  );
}
