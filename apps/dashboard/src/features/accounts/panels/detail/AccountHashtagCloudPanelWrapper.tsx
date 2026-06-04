'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountHashtagCloud } from '@/features/accounts/AccountHashtagCloud';

export function AccountHashtagCloudPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountHashtagCloud accountId={accountId} />
    </PanelShell>
  );
}
