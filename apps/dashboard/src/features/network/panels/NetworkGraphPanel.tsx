'use client'

import { useEffect, useState } from 'react'
import { useNetworkContext } from '../NetworkContext'

export function NetworkGraphPanel() {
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

  if (isLoading && !filteredData) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <svg className="h-8 w-8 animate-spin text-cyan-500/60" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        <p className="text-xs text-content-muted">Scanning network topology...</p>
      </div>
    )
  }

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
          <p className="text-xs font-medium text-red-400">Network scan failed</p>
          <p className="mt-0.5 text-xs text-content-muted">{error instanceof Error ? error.message : 'Unknown error'}</p>
        </div>
      </div>
    )
  }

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
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span className="text-xs text-content">Refreshing...</span>
          </div>
        </div>
      )}
    </div>
  )
}
