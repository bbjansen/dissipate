'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { BehaviorFingerprint } from '@/features/accounts/behavior-fingerprint';

export function AccountBehaviorFingerprintPanelWrapper(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <BehaviorFingerprint account={account} />
    </PanelShell>
  );
}
