'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { DemographicProfile } from '@/features/accounts/DemographicProfile';

export function AccountDemographicProfilePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <DemographicProfile accountId={accountId} />
    </PanelShell>
  );
}
