'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/PanelShell';
import { useNetworkContext } from '../NetworkContext';
import { TopEdgesPanel } from '../TopEdgesPanel';
import type { NetworkGraphResponse } from '../hooks/useNetworkGraph';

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
