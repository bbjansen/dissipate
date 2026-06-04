'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/panel-shell';
import { useActivityFeed } from '@/features/home/hooks/use-stats';
import type { ActivityFeedItem } from '@/features/home/hooks/use-stats';
import { ThreatLevelGauge } from '../threat-level-gauge';

function useActivityFeedData(): PanelDataState<ActivityFeedItem[]> {
  const { data, isLoading, isError, refetch } = useActivityFeed();
  return {
    data: !isLoading ? data : undefined,
    isLoading,
    isEmpty: !isLoading && (!data || data.length === 0),
    isError,
    error: undefined,
    retry: refetch,
  };
}

export function ThreatLevelPanelWrapper() {
  const state = useActivityFeedData();
  return (
    <PanelShell state={state} emptyMessage="Waiting for data...">
      {(items) => <ThreatLevelGauge items={items} />}
    </PanelShell>
  );
}
