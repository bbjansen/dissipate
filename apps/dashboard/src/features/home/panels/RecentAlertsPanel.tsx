'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/PanelShell';
import { useRecentAlerts } from '../hooks/useStats';
import type { AlertItem } from '../hooks/useStats';
import { RecentAlertsFeed } from '../RecentAlertsFeed';

function useRecentAlertsData(): PanelDataState<AlertItem[]> {
  const { data, isLoading, isError, refetch } = useRecentAlerts();
  return {
    data: !isLoading ? data?.items : undefined,
    isLoading,
    isEmpty: !isLoading && (!data || data.items.length === 0),
    isError,
    error: undefined,
    retry: refetch,
  };
}

export function RecentAlertsPanel() {
  const state = useRecentAlertsData();
  return (
    <PanelShell state={state} emptyMessage="No active alerts — all clear">
      {(alerts) => <RecentAlertsFeed alerts={alerts} />}
    </PanelShell>
  );
}
