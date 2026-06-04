'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountRiskTimeline } from '@/features/accounts/AccountRiskTimeline';

export function AccountRiskTimelinePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountRiskTimeline accountId={accountId} />
    </PanelShell>
  );
}
