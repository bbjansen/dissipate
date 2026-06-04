'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountHashtagCloud } from '@/features/accounts/account-hashtag-cloud';

export function AccountHashtagCloudPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountHashtagCloud accountId={accountId} />
    </PanelShell>
  );
}
