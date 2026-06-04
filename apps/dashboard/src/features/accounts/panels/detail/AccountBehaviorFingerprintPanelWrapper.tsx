'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { BehaviorFingerprint } from '@/features/accounts/BehaviorFingerprint';

export function AccountBehaviorFingerprintPanelWrapper(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <BehaviorFingerprint account={account} />
    </PanelShell>
  );
}
