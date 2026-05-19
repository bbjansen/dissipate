'use client'

import { Suspense, useEffect, useState } from 'react'
import type { WorkspaceConfig, IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import {
  NETWORK_PANELS,
  NETWORK_PRESETS,
  buildNetworkPreset,
} from '@/features/network/network.workspace'
import { NetworkContextProvider, useNetworkContext } from '@/features/network/NetworkContext'
import { NetworkFilters } from '@/features/network/NetworkFilters'
import { NetworkLegend } from '@/features/network/NetworkLegend'
import { NetworkStats } from '@/features/network/NetworkStats'
import { NetworkTimeSlider } from '@/features/network/NetworkTimeSlider'
import { TopEdgesPanel } from '@/features/network/TopEdgesPanel'
import { PathFinderPanel } from '@/features/network/PathFinderPanel'
import { SelectionPanel } from '@/features/network/SelectionPanel'
import type { GlobalNetworkGraphHandle } from '@/features/network/GlobalNetworkGraph'
import type { Ref } from 'react'

// ---------------------------------------------------------------------------
// SSR-safe lazy-loaded components (Sigma.js requires DOM/WebGL)
// ---------------------------------------------------------------------------

function LazyGlobalNetworkGraph() {
  const {
    data,
    filteredData,
    isLoading,
    isError,
    error,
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
  } = useNetworkContext()

  const [GraphComp, setGraphComp] = useState<typeof import('@/features/network/GlobalNetworkGraph').GlobalNetworkGraph | null>(null)

  useEffect(() => {
    let cancelled = false
    import('@/features/network/GlobalNetworkGraph').then((mod) => {
      if (!cancelled) setGraphComp(() => mod.GlobalNetworkGraph)
    })
    return () => { cancelled = true }
  }, [])

  // Loading state — no data yet
  if (isLoading && !filteredData) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <svg className="h-8 w-8 animate-spin text-cyan-500/60" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        <p className="text-xs text-gray-500">Scanning network topology...</p>
      </div>
    )
  }

  // Error state
  if (isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-red-400">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
        </div>
        <div className="text-center">
          <p className="text-sm font-medium text-red-400">Network scan failed</p>
          <p className="mt-0.5 text-xs text-gray-500">{error instanceof Error ? error.message : 'Unknown error'}</p>
        </div>
      </div>
    )
  }

  // Graph component not yet loaded
  if (!GraphComp || !data) {
    return (
      <div className="flex h-full items-center justify-center">
        <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    )
  }

  return (
    <div className="relative h-full w-full">
      <GraphComp
        ref={graphHandleRef as Ref<GlobalNetworkGraphHandle>}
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
      {/* Loading overlay when refreshing with existing data */}
      {isLoading && filteredData && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-gray-950/40 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-lg bg-gray-900/80 px-4 py-2">
            <svg className="h-4 w-4 animate-spin text-cyan-400" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span className="text-xs text-gray-300">Refreshing...</span>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Panel components
// ---------------------------------------------------------------------------

function GraphPanel() {
  return <LazyGlobalNetworkGraph />
}

function StatsPanel() {
  const { stats, handleClusterSelect, selectedCluster } = useNetworkContext()
  if (!stats) return <PanelShell><p className="text-xs text-gray-500">No data</p></PanelShell>
  return (
    <PanelShell>
      <NetworkStats
        nodeCount={stats.nodeCount}
        edgeCount={stats.edgeCount}
        avgWeight={stats.avgWeight}
        clusterCount={stats.clusterCount}
        clusters={stats.clusters}
        onClusterSelect={handleClusterSelect}
        selectedCluster={selectedCluster}
      />
    </PanelShell>
  )
}

function NeighborhoodPanelWrapper() {
  const { liveGraph, selectedNodeId, setSelectedNodeId } = useNetworkContext()
  const [Comp, setComp] = useState<typeof import('@/features/network/NeighborhoodPanel').NeighborhoodPanel | null>(null)

  useEffect(() => {
    let cancelled = false
    import('@/features/network/NeighborhoodPanel').then((mod) => {
      if (!cancelled) setComp(() => mod.NeighborhoodPanel)
    })
    return () => { cancelled = true }
  }, [])

  if (!Comp) {
    return (
      <PanelShell>
        <div className="flex h-full items-center justify-center">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      </PanelShell>
    )
  }

  if (!selectedNodeId) {
    return (
      <PanelShell>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-gray-500">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-gray-600">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
          </svg>
          <p className="text-xs">Click a node to inspect</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <Comp
      graph={liveGraph}
      nodeId={selectedNodeId}
      onClose={() => setSelectedNodeId(null)}
    />
  )
}

function TopEdgesPanelWrapper() {
  const { filteredData, handleEdgeSelect } = useNetworkContext()
  if (!filteredData || filteredData.edges.length === 0) {
    return <PanelShell><p className="text-xs text-gray-500">No edge data</p></PanelShell>
  }
  return (
    <PanelShell>
      <TopEdgesPanel data={filteredData} onEdgeSelect={handleEdgeSelect} />
    </PanelShell>
  )
}

function PathFinderPanelWrapper() {
  const { graphHandleRef, handleHighlightPath } = useNetworkContext()
  const graph = graphHandleRef.current?.getGraph() ?? null
  return (
    <PanelShell>
      <PathFinderPanel graph={graph} onHighlightPath={handleHighlightPath} />
    </PanelShell>
  )
}

function TimeSliderPanelWrapper() {
  const { earliestTimestamp, handleTimeWindowChange, isLoading } = useNetworkContext()
  if (!earliestTimestamp) {
    return <PanelShell><p className="text-xs text-gray-500">No timeline data</p></PanelShell>
  }
  return (
    <PanelShell>
      <NetworkTimeSlider
        earliestTimestamp={earliestTimestamp}
        onTimeWindowChange={handleTimeWindowChange}
        isLoading={isLoading}
      />
    </PanelShell>
  )
}

function LegendPanelWrapper() {
  return (
    <PanelShell>
      <NetworkLegend />
    </PanelShell>
  )
}

function SelectionPanelWrapper() {
  const {
    multiSelectedNodes,
    liveGraph,
    handleClearSelection,
    handleFindConnections,
  } = useNetworkContext()

  if (multiSelectedNodes.size === 0) {
    return (
      <PanelShell>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-gray-500">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-gray-600">
            <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-xs">Shift+click nodes to multi-select</p>
        </div>
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <SelectionPanel
        selectedNodes={multiSelectedNodes}
        graph={liveGraph}
        onClearSelection={handleClearSelection}
        onFindConnections={handleFindConnections}
      />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'network-graph': () => <GraphPanel />,
  'network-stats': () => <StatsPanel />,
  'network-neighborhood': () => <NeighborhoodPanelWrapper />,
  'network-top-edges': () => <TopEdgesPanelWrapper />,
  'network-path-finder': () => <PathFinderPanelWrapper />,
  'network-time-slider': () => <TimeSliderPanelWrapper />,
  'network-legend': () => <LegendPanelWrapper />,
  'network-selection': () => <SelectionPanelWrapper />,
}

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
  } = useNetworkContext()

  return (
    <div className="flex items-center gap-3">
      <NetworkFilters
        params={params}
        onApply={setParams}
        isLoading={isLoading}
        hiddenEdgeTypes={hiddenEdgeTypes}
        onToggleEdgeType={handleToggleEdgeType}
      />
      {/* Animate flows toggle */}
      {filteredData && (
        <button
          type="button"
          onClick={() => setAnimateFlows(!animateFlows)}
          title="Visualize data flow patterns"
          className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[11px] font-medium backdrop-blur-md transition-all ${
            animateFlows
              ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-400'
              : 'border-gray-700/30 bg-gray-900/70 text-gray-500 hover:text-gray-300'
          }`}
        >
          <span className={`inline-block h-1.5 w-1.5 rounded-full transition-colors ${animateFlows ? 'bg-cyan-400' : 'bg-gray-600'}`} />
          Flows
        </button>
      )}
      {/* Hidden nodes indicator */}
      {hiddenNodes.size > 0 && (
        <button
          type="button"
          onClick={() => setHiddenNodes(new Set())}
          className="flex items-center gap-2 rounded-lg border border-gray-700/30 bg-gray-900/80 px-3 py-1.5 text-[11px] text-gray-400 backdrop-blur-sm transition-colors hover:bg-gray-800 hover:text-gray-200"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
          {hiddenNodes.size} hidden
          <span className="ml-1 rounded bg-gray-700/60 px-1.5 py-0.5 text-[10px]">Show all</span>
        </button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Inner workspace (needs context)
// ---------------------------------------------------------------------------

function NetworkWorkspaceInner() {
  const [Workspace, setWorkspace] = useState<typeof import('@/shared/components/DockviewWorkspace').DockviewWorkspace | null>(null)

  useEffect(() => {
    let cancelled = false
    import('@/shared/components/DockviewWorkspace').then((mod) => {
      if (!cancelled) setWorkspace(() => mod.DockviewWorkspace)
    })
    return () => { cancelled = true }
  }, [])

  const config: WorkspaceConfig = {
    pageId: 'network',
    title: 'Network Graph',
    subtitle: 'CIB relationship mapping',
    components: panelComponents,
    panels: NETWORK_PANELS,
    presets: NETWORK_PRESETS,
    buildPreset: buildNetworkPreset,
    defaultPreset: 'analysis',
    headerRight: <NetworkHeaderRight />,
  }

  if (!Workspace) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-950">
        <div className="flex items-center gap-3 text-sm text-gray-500">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  return <Workspace config={config} />
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

function NetworkPageInner() {
  return (
    <NetworkContextProvider>
      <NetworkWorkspaceInner />
    </NetworkContextProvider>
  )
}

export default function NetworkPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
        </div>
      }
    >
      <NetworkPageInner />
    </Suspense>
  )
}
