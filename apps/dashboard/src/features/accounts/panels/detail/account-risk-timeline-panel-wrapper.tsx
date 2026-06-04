'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountRiskTimeline } from '@/features/accounts/account-risk-timeline';

export function AccountRiskTimelinePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <AccountRiskTimeline accountId={accountId} />
    </PanelShell>
  );
}
