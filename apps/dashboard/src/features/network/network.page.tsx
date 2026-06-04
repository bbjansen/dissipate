'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/dockview-workspace';
import { networkPanelComponents } from './panels';
import {
  NETWORK_PANELS,
  NETWORK_PRESETS,
  NETWORK_DEFAULT_PRESET,
  buildNetworkPreset,
  guestPanels,
} from './network.workspace';
import { useNetworkContext } from './network-context';
import { NetworkFilters } from './network-filters';

// ---------------------------------------------------------------------------
// Header controls — filters + animate toggle
// ---------------------------------------------------------------------------

function NetworkHeaderRight() {
  const {
    params,
    setParams,
    isLoading,
    hiddenEdgeTypes,
    handleToggleEdgeType,
    animateFlows,
    setAnimateFlows,
    hiddenNodes,
    setHiddenNodes,
    filteredData,
  } = useNetworkContext();

  return (
    <div className="flex items-center gap-3">
      <NetworkFilters
        params={params}
        onApply={setParams}
        isLoading={isLoading}
        hiddenEdgeTypes={hiddenEdgeTypes}
        onToggleEdgeType={handleToggleEdgeType}
      />
      {filteredData && (
        <button
          type="button"
          onClick={() => setAnimateFlows(!animateFlows)}
          title="Visualize data flow patterns"
          className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[11px] font-medium backdrop-blur-md transition-all ${
            animateFlows
              ? 'border-cyan-500/40 bg-cyan-500/10 text-accent'
              : 'border-border/30 bg-surface-card text-content-muted hover:text-white'
          }`}
        >
          <span
            className={`inline-block h-1.5 w-1.5 rounded-full transition-colors ${animateFlows ? 'bg-cyan-400' : 'bg-gray-600'}`}
          />
          Flows
        </button>
      )}
      {hiddenNodes.size > 0 && (
        <button
          type="button"
          onClick={() => setHiddenNodes(new Set())}
          className="flex items-center gap-2 rounded-lg border border-border/30 bg-surface-card px-3 py-1.5 text-[11px] text-content-secondary backdrop-blur-sm transition-colors hover:bg-gray-800 hover:text-white"
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
          {hiddenNodes.size} hidden
          <span className="ml-1 rounded bg-gray-700/60 px-1.5 py-0.5 text-[10px]">Show all</span>
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page inner
// ---------------------------------------------------------------------------

const config: WorkspaceConfig = {
  pageId: 'network',
  title: 'Network Graph',
  subtitle: 'CIB relationship mapping',
  components: networkPanelComponents as any,
  panels: NETWORK_PANELS,
  presets: NETWORK_PRESETS,
  buildPreset: buildNetworkPreset,
  defaultPreset: NETWORK_DEFAULT_PRESET,
};

export function NetworkPageInner() {
  return (
    <DockviewWorkspace config={config} actions={<NetworkHeaderRight />} guestPanels={guestPanels} />
  );
}
