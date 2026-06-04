'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountObservationTimeline } from '@/features/accounts/AccountObservationTimeline';

export function AccountObservationTimelinePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountObservationTimeline accountId={accountId} />
    </PanelShell>
  );
}
