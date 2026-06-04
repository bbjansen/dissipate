'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/PanelShell';
import { useCollectorHealth } from '../hooks/useStats';
import type { CollectorHealthBucket } from '../hooks/useStats';
import { CollectorHealthSummary } from '../CollectorHealthSummary';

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
