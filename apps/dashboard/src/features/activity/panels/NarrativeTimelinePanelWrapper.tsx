'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/PanelShell';
import { useActivityFeed } from '@/features/home/hooks/useStats';
import type { ActivityFeedItem } from '@/features/home/hooks/useStats';
import { NarrativeTimelinePanel as NarrativeTimelineChart } from '../ActivityCharts';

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

export function NarrativeTimelinePanelWrapper() {
  const state = useActivityFeedData();
  return (
    <PanelShell state={state} emptyMessage="Waiting for data...">
      {(items) => <NarrativeTimelineChart items={items} />}
    </PanelShell>
  );
}
