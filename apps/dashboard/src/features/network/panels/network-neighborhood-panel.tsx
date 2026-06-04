'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { NeighborhoodPanel } from '@/features/network/neighborhood-panel';
import { useNetworkContext } from '../network-context';

export function NetworkNeighborhoodPanel() {
  const { liveGraph, selectedNodeId, setSelectedNodeId } = useNetworkContext();

  if (!selectedNodeId) {
    return (
      <PanelShellBasic>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-content-muted">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-content-muted"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
          </svg>
          <p className="text-xs">Click a node to inspect</p>
        </div>
      </PanelShellBasic>
    );
  }

  return (
    <NeighborhoodPanel
      graph={liveGraph}
      nodeId={selectedNodeId}
      onClose={() => setSelectedNodeId(null)}
    />
  );
}
