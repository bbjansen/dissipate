'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/panel-shell';
import { useCollectorHealth } from '../hooks/use-stats';
import type { CollectorHealthBucket } from '../hooks/use-stats';
import { CollectorHealthSummary } from '../collector-health-summary';

function useCollectorHealthData(): PanelDataState<CollectorHealthBucket[]> {
  const { data, isLoading, isError, refetch } = useCollectorHealth();
  return {
    data: !isLoading ? data : undefined,
    isLoading,
    isEmpty: !isLoading && (!data || data.length === 0),
    isError,
    error: undefined,
    retry: refetch,
  };
}

export function CollectorHealthPanel() {
  const state = useCollectorHealthData();
  return (
    <PanelShell state={state} emptyMessage="No collector data available">
      {(buckets) => <CollectorHealthSummary buckets={buckets} />}
    </PanelShell>
  );
}
