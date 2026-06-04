'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/panel-shell';
import { useNetworkContext } from '../network-context';
import { NetworkStats } from '../network-stats';

function useNetworkStatsData() {
  const { stats, isLoading, isError, error } = useNetworkContext();
  const state: PanelDataState<NonNullable<typeof stats>> = {
    data: stats ?? undefined,
    isLoading,
    isEmpty: !isLoading && !stats,
    isError,
    error: error instanceof Error ? error : undefined,
    retry: undefined,
  };
  return state;
}

export function NetworkStatsPanel() {
  const state = useNetworkStatsData();
  const { handleClusterSelect, selectedCluster } = useNetworkContext();

  return (
    <PanelShell state={state} emptyMessage="No network data">
      {(stats) => (
        <NetworkStats
          nodeCount={stats.nodeCount}
          edgeCount={stats.edgeCount}
          avgWeight={stats.avgWeight}
          clusterCount={stats.clusterCount}
          clusters={stats.clusters}
          onClusterSelect={handleClusterSelect}
          selectedCluster={selectedCluster}
        />
      )}
    </PanelShell>
  );
}
