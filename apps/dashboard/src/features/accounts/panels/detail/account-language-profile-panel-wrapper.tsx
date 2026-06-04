'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountLanguageProfile } from '@/features/accounts/account-language-profile';

export function AccountLanguageProfilePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountLanguageProfile accountId={accountId} />
    </PanelShell>
  );
}
