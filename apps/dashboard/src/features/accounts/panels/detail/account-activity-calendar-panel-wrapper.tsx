'use client';

import { PanelShell, type IDockviewPanelProps } from '@/shared/components/dockview-workspace';
import { useAccountDetailContext } from '@/features/accounts/account-detail-context';
import { AccountActivityCalendar } from '@/features/accounts/account-activity-calendar';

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
