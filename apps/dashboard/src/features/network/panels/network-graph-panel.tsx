'use client';

import { PanelShell, type PanelDataState } from '@/shared/components/panel-shell';
import { GlobalNetworkGraph } from '@/features/network/global-network-graph';
import { useNetworkContext } from '../network-context';
import type { NetworkGraphResponse } from '../hooks/use-network-graph';

function useNetworkGraphData(): PanelDataState<NetworkGraphResponse> {
  const { data, filteredData, isLoading, isError, error } = useNetworkContext();
  return {
    data: data ?? undefined,
    isLoading: isLoading && !filteredData,
    isEmpty: !isLoading && !data,
    isError,
    error: error instanceof Error ? error : undefined,
    retry: undefined,
  };
}

export function NetworkGraphPanel() {
  const state = useNetworkGraphData();
  const {
    filteredData,
    isLoading,
    selectedCluster,
    hiddenEdgeTypes,
    pathNodes,
    pathEdges,
    animateFlows,
    replayTo,
    contextMenuActions,
    hiddenNodes,
    multiSelectedNodes,
    graphHandleRef,
    handleNodeSelect,
    handleGraphReady,
    handleToggleNodeSelection,
    handleBoxSelect,
  } = useNetworkContext();

  return (
    <PanelShell state={state} emptyMessage="No network data available">
      {(data) => (
        <div className="relative h-full w-full">
          <GlobalNetworkGraph
            ref={graphHandleRef}
            data={data}
            highlightedNodes={selectedCluster}
            hiddenEdgeTypes={hiddenEdgeTypes}
            pathNodes={pathNodes}
            pathEdges={pathEdges}
            onNodeSelect={handleNodeSelect}
            animateFlows={animateFlows}
            replayCutoff={replayTo}
            onGraphReady={handleGraphReady}
            contextMenuActions={contextMenuActions}
            hiddenNodes={hiddenNodes.size > 0 ? hiddenNodes : null}
            selectedNodes={multiSelectedNodes.size > 0 ? multiSelectedNodes : null}
            onToggleNodeSelection={handleToggleNodeSelection}
            onBoxSelect={handleBoxSelect}
          />
          {isLoading && filteredData && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-surface/40 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 rounded-lg bg-surface-card px-4 py-2">
                <svg className="h-4 w-4 animate-spin text-accent" viewBox="0 0 24 24" fill="none">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="3"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                <span className="text-xs text-content">Refreshing...</span>
              </div>
            </div>
          )}
        </div>
      )}
    </PanelShell>
  );
}
