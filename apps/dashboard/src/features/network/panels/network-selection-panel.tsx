'use client';

import { PanelShellBasic } from '@/shared/components/panel-shell';
import { useNetworkContext } from '../network-context';
import { SelectionPanel } from '../selection-panel';

export function NetworkSelectionPanel() {
  const { multiSelectedNodes, liveGraph, handleClearSelection, handleFindConnections } =
    useNetworkContext();

  if (multiSelectedNodes.size === 0) {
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
            <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-xs">Shift+click nodes to multi-select</p>
        </div>
      </PanelShellBasic>
    );
  }

  return (
    <PanelShellBasic>
      <SelectionPanel
        selectedNodes={multiSelectedNodes}
        graph={liveGraph}
        onClearSelection={handleClearSelection}
        onFindConnections={handleFindConnections}
      />
    </PanelShellBasic>
  );
}
