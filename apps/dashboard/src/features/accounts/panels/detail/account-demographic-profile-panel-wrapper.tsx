'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { DemographicProfile } from '@/features/accounts/demographic-profile';

export function AccountDemographicProfilePanelWrapper(_props: IDockviewPanelProps) {
  const { accountId } = useAccountDetailContext();
  return (
    <PanelShell>
      <DemographicProfile accountId={accountId} />
    </PanelShell>
  );
}
