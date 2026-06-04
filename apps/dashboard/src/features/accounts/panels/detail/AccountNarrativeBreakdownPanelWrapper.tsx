'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { NarrativeBreakdown } from '@/features/accounts/NarrativeBreakdown';

export function AccountNarrativeBreakdownPanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <NarrativeBreakdown accountId={accountId} />
    </PanelShell>
  );
}
