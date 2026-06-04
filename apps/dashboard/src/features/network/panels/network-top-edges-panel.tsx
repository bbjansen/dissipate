'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/panel-shell';
import { useNetworkContext } from '../network-context';
import { TopEdgesPanel } from '../top-edges-panel';
import type { NetworkGraphResponse } from '../hooks/use-network-graph';

function useNetworkTopEdgesData() {
  const { filteredData, isLoading, isError, error } = useNetworkContext();
  const hasEdges = !!filteredData && filteredData.edges.length > 0;
  const state: PanelDataState<NetworkGraphResponse> = {
    data: hasEdges ? filteredData : undefined,
    isLoading,
    isEmpty: !isLoading && !hasEdges,
    isError,
    error: error instanceof Error ? error : undefined,
    retry: undefined,
  };
  return state;
}

export function NetworkTopEdgesPanel() {
  const state = useNetworkTopEdgesData();
  const { handleEdgeSelect } = useNetworkContext();

  return (
    <PanelShell state={state} emptyMessage="No edge data">
      {(data) => <TopEdgesPanel data={data} onEdgeSelect={handleEdgeSelect} />}
    </PanelShell>
  );
}
