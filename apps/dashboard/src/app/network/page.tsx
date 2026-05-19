'use client'

import { Suspense, useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { NetworkFilters } from '@/features/network/NetworkFilters'
import { NetworkLegend } from '@/features/network/NetworkLegend'
import { NetworkStats } from '@/features/network/NetworkStats'
import type { ClusterInfo } from '@/features/network/NetworkStats'
import type { EdgeType } from '@/features/network/network.constants'
import { NetworkTimeSlider } from '@/features/network/NetworkTimeSlider'
import { TopEdgesPanel } from '@/features/network/TopEdgesPanel'
import { PathFinderPanel } from '@/features/network/PathFinderPanel'
import { SelectionPanel } from '@/features/network/SelectionPanel'
import type { ContextMenuAction } from '@/features/network/NodeContextMenu'
const NeighborhoodPanel = dynamic(
  () => import('@/features/network/NeighborhoodPanel').then((m) => m.NeighborhoodPanel),
  { ssr: false },
)
import type { GlobalNetworkGraphHandle } from '@/features/network/GlobalNetworkGraph'
import {
  useNetworkGraph,
  type NetworkFilterParams,
  type NetworkGraphResponse,
} from '@/features/network/hooks/useNetworkGraph'

const GlobalNetworkGraph = dynamic(
  () =>
    import('@/features/network/GlobalNetworkGraph').then(
      (mod) => mod.GlobalNetworkGraph,
    ),
  { ssr: false },
)

const DEFAULT_PARAMS: NetworkFilterParams = {
  hours: 1,
  min_weight: 0.5,
  limit: 500,
}

function computeStats(data: NetworkGraphResponse) {
  const nodeCount = data.nodes.length
  const edgeCount = data.edges.length

  let avgWeight = 0
  if (edgeCount > 0) {
    const total = data.edges.reduce((sum, e) => {
      const w = typeof e.weight === 'string' ? parseFloat(e.weight) : e.weight
      return sum + (Number.isFinite(w) ? w : 0)
    }, 0)
    avgWeight = total / edgeCount
  }

  // Union-find for connected components
  const parent = new Map<string, string>()

  function find(x: string): string {
    let root = x
    while (parent.get(root) !== root) {
      root = parent.get(root) ?? root
    }
    let cur = x
    while (cur !== root) {
      const next = parent.get(cur) ?? root
      parent.set(cur, root)
      cur = next
    }
    return root
  }

  function union(a: string, b: string) {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent.set(ra, rb)
  }

  // Build node lookup for coordination scores
  const nodeScores = new Map<string, number>()
  for (const node of data.nodes) {
    const key = (node as any).platform_author_id ?? node.id
    parent.set(key, key)
    nodeScores.set(key, node.coordination_score ?? 0)
  }

  // Build adjacency for density calculation
  const nodeEdgeCount = new Map<string, number>()
  for (const edge of data.edges) {
    const source = (edge as any).source_platform_author_id ?? edge.source
    const target = (edge as any).target_platform_author_id ?? edge.target
    if (parent.has(source) && parent.has(target)) {
      union(source, target)
      nodeEdgeCount.set(source, (nodeEdgeCount.get(source) ?? 0) + 1)
      nodeEdgeCount.set(target, (nodeEdgeCount.get(target) ?? 0) + 1)
    }
  }

  // Group nodes by cluster root
  const clusterNodes = new Map<string, string[]>()
  for (const key of parent.keys()) {
    const root = find(key)
    const group = clusterNodes.get(root)
    if (group) {
      group.push(key)
    } else {
      clusterNodes.set(root, [key])
    }
  }

  // Count edges per cluster
  const clusterEdgeCount = new Map<string, number>()
  for (const edge of data.edges) {
    const source = (edge as any).source_platform_author_id ?? edge.source
    if (parent.has(source)) {
      const root = find(source)
      clusterEdgeCount.set(root, (clusterEdgeCount.get(root) ?? 0) + 1)
    }
  }

  // Build sorted cluster info list
  const clusters: ClusterInfo[] = Array.from(clusterNodes.entries())
    .map(([root, members]) => {
      const n = members.length
      const scores = members.map((m) => nodeScores.get(m) ?? 0)
      const avgCoordination = scores.reduce((a, b) => a + b, 0) / n
      const edges = clusterEdgeCount.get(root) ?? 0
      const maxPossibleEdges = (n * (n - 1)) / 2
      const density = maxPossibleEdges > 0 ? edges / maxPossibleEdges : 0

      return {
        id: root,
        nodeIds: new Set(members),
        nodeCount: n,
        edgeCount: edges,
        avgCoordinationScore: avgCoordination,
        density: Math.min(1, density),
      }
    })
    .sort((a, b) => b.nodeCount - a.nodeCount)

  const clusterCount = clusters.length

  return { nodeCount, edgeCount, avgWeight, clusterCount, clusters }
}

function NetworkPageInner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const highlightId = searchParams.get('highlight')

  // If highlight param is present, widen time window to 24h to find the node
  const [params, setParams] = useState<NetworkFilterParams>(
    highlightId ? { ...DEFAULT_PARAMS, hours: 24 } : DEFAULT_PARAMS,
  )
  const [selectedCluster, setSelectedCluster] = useState<Set<string> | null>(null)
  const [hiddenEdgeTypes, setHiddenEdgeTypes] = useState<Set<EdgeType>>(new Set())
  const [pathNodes, setPathNodes] = useState<Set<string> | null>(null)
  const [pathEdges, setPathEdges] = useState<Set<string> | null>(null)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [animateFlows, setAnimateFlows] = useState(false)
  const [liveGraph, setLiveGraph] = useState<any>(null)
  const [hiddenNodes, setHiddenNodes] = useState<Set<string>>(new Set())
  const [multiSelectedNodes, setMultiSelectedNodes] = useState<Set<string>>(new Set())
  const graphHandleRef = useRef<GlobalNetworkGraphHandle>(null)
  const { data, isLoading, isError, error } = useNetworkGraph(params)

  // Auto-select node from ?highlight= URL param and open sidebar
  useEffect(() => {
    if (highlightId && data && !selectedNodeId) {
      // Check if node exists in the loaded graph data
      const nodeExists = data.nodes.some(
        (n: any) => (n.platform_author_id ?? n.id) === highlightId,
      )
      if (nodeExists) {
        setSelectedNodeId(highlightId)
        setSelectedCluster(new Set([highlightId]))
      }
    }
  }, [highlightId, data, selectedNodeId])

  // Time-filtering state for replay — filters client-side, no re-fetch
  const [replayTo, setReplayTo] = useState<Date | null>(null)

  const earliestTimestamp = useMemo(() => {
    if (!data || data.edges.length === 0) return null
    let min = Infinity
    for (const edge of data.edges) {
      const ws = edge.window_start
      if (ws) {
        const t = new Date(ws).getTime()
        if (t < min) min = t
      }
    }
    return min === Infinity ? null : new Date(min)
  }, [data])

  // Client-side filtered data for replay — no API calls during playback
  const filteredData = useMemo(() => {
    if (!data || !replayTo) return data
    const cutoff = replayTo.getTime()
    const filteredEdges = data.edges.filter((e) => {
      const ws = e.window_start
      if (!ws) return true
      return new Date(ws).getTime() <= cutoff
    })
    // Only show nodes that have at least one visible edge
    const visibleNodeIds = new Set<string>()
    for (const e of filteredEdges) {
      const src = (e as any).source_platform_author_id ?? e.source
      const tgt = (e as any).target_platform_author_id ?? e.target
      visibleNodeIds.add(src)
      visibleNodeIds.add(tgt)
    }
    const filteredNodes = data.nodes.filter((n) => {
      const key = (n as any).platform_author_id ?? n.id
      return visibleNodeIds.has(key)
    })
    return { nodes: filteredNodes, edges: filteredEdges }
  }, [data, replayTo])

  const stats = useMemo(() => {
    if (!filteredData) return null
    return computeStats(filteredData)
  }, [filteredData])

  const handleTimeWindowChange = useCallback(
    (window: { from: Date; to: Date }) => {
      setReplayTo(window.to)
    },
    [],
  )

  const handleClusterSelect = useCallback((nodeIds: Set<string> | null) => {
    setSelectedCluster(nodeIds)
  }, [])

  const handleToggleEdgeType = useCallback((edgeType: EdgeType) => {
    setHiddenEdgeTypes((prev) => {
      const next = new Set(prev)
      if (next.has(edgeType)) {
        next.delete(edgeType)
      } else {
        next.add(edgeType)
      }
      return next
    })
  }, [])

  const handleHighlightPath = useCallback(
    (nodes: Set<string> | null, edges: Set<string> | null) => {
      setPathNodes(nodes)
      setPathEdges(edges)
    },
    [],
  )

  const handleGraphReady = useCallback((graph: any) => {
    setLiveGraph(graph)
  }, [])

  const handleNodeSelect = useCallback((nodeId: string) => {
    setSelectedNodeId((prev) => (prev === nodeId ? null : nodeId))
  }, [])

  const handleEdgeSelect = useCallback(
    (source: string, target: string) => {
      // Highlight both endpoints of the edge in the graph
      setSelectedCluster(new Set([source, target]))
    },
    [],
  )

  // --- Context menu actions ---
  const contextMenuActions: ContextMenuAction = useMemo(
    () => ({
      viewAccount: (nodeId: string) => {
        router.push(`/accounts/${encodeURIComponent(nodeId)}`)
      },
      centerOnNode: (nodeId: string) => {
        const sigma = (graphHandleRef.current as any)?.__sigma
        // Access the sigma instance via the ref chain. Since we expose the graph via
        // getGraph(), we need to use the sigma instance from the ref to animate camera.
        // As a fallback we can access it indirectly. The graph stores node positions.
        const graph = graphHandleRef.current?.getGraph()
        if (!graph || !graph.hasNode(nodeId)) return
        const attrs = graph.getNodeAttributes(nodeId)
        // Find the container's sigma instance via DOM. Since sigma writes a data attr,
        // we just set the cluster highlight to trigger the visual focus.
        setSelectedCluster(new Set([nodeId]))
        setSelectedNodeId(nodeId)
      },
      setPathSource: (nodeId: string) => {
        // This will be picked up by PathFinderPanel if we expose a way to set it.
        // For now, highlight the node and set it as selectedNodeId so the user can
        // use the path finder panel with it pre-filled. We store it in sessionStorage
        // so PathFinderPanel can read it.
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('pathFinderSource', nodeId)
        }
        setSelectedNodeId(nodeId)
      },
      highlightNeighborhood: (nodeId: string) => {
        const graph = graphHandleRef.current?.getGraph()
        if (!graph || !graph.hasNode(nodeId)) return
        const neighbors = new Set<string>([nodeId])
        graph.forEachNeighbor(nodeId, (neighbor) => {
          neighbors.add(neighbor)
        })
        setSelectedCluster(neighbors)
      },
      copyAccountId: (nodeId: string) => {
        navigator.clipboard.writeText(nodeId)
      },
      hideNode: (nodeId: string) => {
        setHiddenNodes((prev) => {
          const next = new Set(prev)
          next.add(nodeId)
          return next
        })
      },
    }),
    [router],
  )

  // --- Multi-selection handlers ---
  const handleToggleNodeSelection = useCallback((nodeId: string) => {
    setMultiSelectedNodes((prev) => {
      const next = new Set(prev)
      if (next.has(nodeId)) {
        next.delete(nodeId)
      } else {
        next.add(nodeId)
      }
      return next
    })
  }, [])

  const handleBoxSelect = useCallback((nodeIds: string[]) => {
    setMultiSelectedNodes((prev) => {
      const next = new Set(prev)
      for (const id of nodeIds) {
        next.add(id)
      }
      return next
    })
  }, [])

  const handleClearSelection = useCallback(() => {
    setMultiSelectedNodes(new Set())
  }, [])

  const handleFindConnections = useCallback(() => {
    // Highlight only edges between selected nodes by setting them as a cluster
    setSelectedCluster(multiSelectedNodes.size > 0 ? new Set(multiSelectedNodes) : null)
  }, [multiSelectedNodes])

  return (
    <div className="flex h-screen flex-col bg-[#030712]">
      {/* Header bar */}
      <div className="shrink-0 border-b border-gray-800/50 bg-gray-950/80 px-4 py-2.5 backdrop-blur-sm">
        <div className="flex items-center gap-4">
          {/* Title cluster */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-cyan-500/10">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-cyan-400"
              >
                <circle cx="6" cy="6" r="2.5" />
                <circle cx="18" cy="6" r="2.5" />
                <circle cx="12" cy="18" r="2.5" />
                <line x1="8.2" y1="7" x2="10.5" y2="16" />
                <line x1="15.8" y1="7" x2="13.5" y2="16" />
                <line x1="8.5" y1="6" x2="15.5" y2="6" />
              </svg>
            </div>
            <div>
              <h1 className="text-sm font-semibold text-gray-200">
                Network Graph
              </h1>
              <p className="text-[10px] text-gray-500">
                CIB relationship mapping
              </p>
            </div>
          </div>

          {/* Divider */}
          <div className="h-8 w-px bg-gray-800/60" />

          {/* Filters inline */}
          <div className="flex-1">
            <NetworkFilters
              params={params}
              onApply={setParams}
              isLoading={isLoading}
              hiddenEdgeTypes={hiddenEdgeTypes}
              onToggleEdgeType={handleToggleEdgeType}
            />
          </div>

          {/* Live indicator */}
          {data && !isLoading && (
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span className="text-[10px] text-emerald-400/80">Live</span>
            </div>
          )}
        </div>
      </div>

      {/* Graph area */}
      <div className="relative min-h-0 flex-1">
        {/* Loading state */}
        {isLoading && !filteredData && (
          <div className="flex h-full flex-col items-center justify-center gap-3">
            <svg
              className="h-8 w-8 animate-spin text-cyan-500/60"
              viewBox="0 0 24 24"
              fill="none"
            >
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
            <p className="text-xs text-gray-500">
              Scanning network topology...
            </p>
          </div>
        )}

        {/* Error state */}
        {isError && (
          <div className="flex h-full flex-col items-center justify-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/10">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-red-400"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-red-400">
                Network scan failed
              </p>
              <p className="mt-0.5 text-xs text-gray-500">
                {error instanceof Error ? error.message : 'Unknown error'}
              </p>
            </div>
          </div>
        )}

        {/* Graph — receives stable `data` ref, replay via reducer not rebuild */}
        {data && (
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
        )}

        {/* Loading overlay when refreshing with existing data */}
        {isLoading && filteredData && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-gray-950/40 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-lg bg-gray-900/80 px-4 py-2">
              <svg
                className="h-4 w-4 animate-spin text-cyan-400"
                viewBox="0 0 24 24"
                fill="none"
              >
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
              <span className="text-xs text-gray-300">
                Refreshing...
              </span>
            </div>
          </div>
        )}

        {/* Path finder panel - top left */}
        {filteredData && (
          <div className="absolute left-4 top-4 z-10 w-72">
            <PathFinderPanel
              graph={graphHandleRef.current?.getGraph() ?? null}
              onHighlightPath={handleHighlightPath}
            />
          </div>
        )}

        {/* Stats overlay - top right */}
        {stats && (
          <div className="absolute right-4 top-4">
            <NetworkStats
              nodeCount={stats.nodeCount}
              edgeCount={stats.edgeCount}
              avgWeight={stats.avgWeight}
              clusterCount={stats.clusterCount}
              clusters={stats.clusters}
              onClusterSelect={handleClusterSelect}
              selectedCluster={selectedCluster}
            />
          </div>
        )}

        {/* Neighborhood panel - slides in from right when a node is selected */}
        {filteredData && selectedNodeId && (
          <div className="absolute right-0 top-0 z-20 h-full w-80 animate-slide-in-right">
            <NeighborhoodPanel
              graph={liveGraph}
              nodeId={selectedNodeId}
              onClose={() => setSelectedNodeId(null)}
            />
          </div>
        )}

        {/* Top edges panel - bottom left */}
        {filteredData && filteredData.edges.length > 0 && (
          <div className="absolute bottom-4 left-4 z-10 w-[420px]">
            <TopEdgesPanel data={filteredData} onEdgeSelect={handleEdgeSelect} />
          </div>
        )}

        {/* Selection panel - bottom center, above the time slider */}
        {filteredData && multiSelectedNodes.size > 0 && (
          <SelectionPanel
            selectedNodes={multiSelectedNodes}
            graph={liveGraph}
            onClearSelection={handleClearSelection}
            onFindConnections={handleFindConnections}
          />
        )}

        {/* Hidden nodes indicator - top center */}
        {hiddenNodes.size > 0 && (
          <div className="absolute left-1/2 top-14 z-10 -translate-x-1/2">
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
              {hiddenNodes.size} node{hiddenNodes.size !== 1 ? 's' : ''} hidden
              <span className="ml-1 rounded bg-gray-700/60 px-1.5 py-0.5 text-[10px]">
                Show all
              </span>
            </button>
          </div>
        )}

        {/* Flow toggle + Legend - bottom right */}
        {filteredData && (
          <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => setAnimateFlows((v) => !v)}
              title="Visualize data flow patterns — edges pulse with intensity proportional to coordination weight"
              className={`pointer-events-auto flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[11px] font-medium backdrop-blur-md transition-all ${
                animateFlows
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-400'
                  : 'border-gray-700/30 bg-gray-900/70 text-gray-500 hover:text-gray-300'
              }`}
            >
              <span className={`inline-block h-1.5 w-1.5 rounded-full transition-colors ${animateFlows ? 'bg-cyan-400' : 'bg-gray-600'}`} />
              Animate flows
            </button>
            <div className="pointer-events-none">
              <NetworkLegend />
            </div>
          </div>
        )}
      </div>

      {/* Time slider for historical replay */}
      {filteredData && earliestTimestamp && (
        <div className="shrink-0">
          <NetworkTimeSlider
            earliestTimestamp={earliestTimestamp}
            onTimeWindowChange={handleTimeWindowChange}
            isLoading={isLoading}
          />
        </div>
      )}
    </div>
  )
}


export default function NetworkPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" /></div>}>
      <NetworkPageInner />
    </Suspense>
  )
}
