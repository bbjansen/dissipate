'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/panel-shell';
import { useRecentAlerts } from '../hooks/use-stats';
import type { AlertItem } from '../hooks/use-stats';
import { RecentAlertsFeed } from '../recent-alerts-feed';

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
