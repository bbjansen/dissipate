'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { NarrativeBreakdown } from '@/features/accounts/narrative-breakdown';

export function AccountNarrativeBreakdownPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <NarrativeBreakdown accountId={accountId} />
    </PanelShell>
  );
}
