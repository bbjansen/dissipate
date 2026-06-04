'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/DockviewWorkspace';
import { useAccountDetailContext } from '@/features/accounts/AccountDetailContext';
import { AccountActivityCalendar } from '@/features/accounts/AccountActivityCalendar';

export function AccountActivityCalendarPanelWrapper(_props: IDockviewPanelProps) {
  const { account } = useAccountDetailContext();
  if (!account) return null;
  return (
    <PanelShell>
      <AccountActivityCalendar
        firstSeenAt={account.first_seen_at}
        lastSeenAt={account.last_seen_at}
        observationCount={account.observation_count ?? 0}
      />
    </PanelShell>
  );
}
