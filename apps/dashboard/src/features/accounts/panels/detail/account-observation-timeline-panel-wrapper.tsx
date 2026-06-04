'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountObservationTimeline } from '@/features/accounts/account-observation-timeline';

export function AccountObservationTimelinePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountObservationTimeline accountId={accountId} />
    </PanelShell>
  );
}
