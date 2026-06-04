/* eslint-disable @typescript-eslint/no-explicit-any, max-lines, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import {
  createContext,
  useContext,
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect,
  type ReactNode,
  type RefObject,
} from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  useNetworkGraph,
  type NetworkFilterParams,
  type NetworkGraphResponse,
} from './hooks/use-network-graph';
import type { EdgeType } from './network.constants';
import type { ClusterInfo } from './network-stats';
import type { ContextMenuAction } from './node-context-menu';
import type { GlobalNetworkGraphHandle } from './global-network-graph';

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const DEFAULT_PARAMS: NetworkFilterParams = {
  hours: 1,
  min_weight: 0.5,
  limit: 500,
};

// ---------------------------------------------------------------------------
// Stats computation (lifted from old page)
// ---------------------------------------------------------------------------

interface ComputedStats {
  nodeCount: number;
  edgeCount: number;
  avgWeight: number;
  clusterCount: number;
  clusters: ClusterInfo[];
}

function computeStats(data: NetworkGraphResponse): ComputedStats {
  const nodeCount = data.nodes.length;
  const edgeCount = data.edges.length;

  let avgWeight = 0;
  if (edgeCount > 0) {
    const total = data.edges.reduce((sum, e) => {
      const w = typeof e.weight === 'string' ? parseFloat(e.weight) : e.weight;
      return sum + (Number.isFinite(w) ? w : 0);
    }, 0);
    avgWeight = total / edgeCount;
  }

  const parent = new Map<string, string>();

  function find(x: string): string {
    let root = x;
    while (parent.get(root) !== root) {
      root = parent.get(root) ?? root;
    }
    let cur = x;
    while (cur !== root) {
      const next = parent.get(cur) ?? root;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  function union(a: string, b: string) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  }

  const nodeScores = new Map<string, number>();
  for (const node of data.nodes) {
    const key = (node as any).platform_author_id ?? node.id;
    parent.set(key, key);
    nodeScores.set(key, node.coordination_score ?? 0);
  }

  const nodeEdgeCount = new Map<string, number>();
  for (const edge of data.edges) {
    const source = (edge as any).source_platform_author_id ?? edge.source;
    const target = (edge as any).target_platform_author_id ?? edge.target;
    if (parent.has(source) && parent.has(target)) {
      union(source, target);
      nodeEdgeCount.set(source, (nodeEdgeCount.get(source) ?? 0) + 1);
      nodeEdgeCount.set(target, (nodeEdgeCount.get(target) ?? 0) + 1);
    }
  }

  const clusterNodes = new Map<string, string[]>();
  for (const key of parent.keys()) {
    const root = find(key);
    const group = clusterNodes.get(root);
    if (group) {
      group.push(key);
    } else {
      clusterNodes.set(root, [key]);
    }
  }

  const clusterEdgeCount = new Map<string, number>();
  for (const edge of data.edges) {
    const source = (edge as any).source_platform_author_id ?? edge.source;
    if (parent.has(source)) {
      const root = find(source);
      clusterEdgeCount.set(root, (clusterEdgeCount.get(root) ?? 0) + 1);
    }
  }

  const clusters: ClusterInfo[] = Array.from(clusterNodes.entries())
    .map(([root, members]) => {
      const n = members.length;
      const scores = members.map((m) => nodeScores.get(m) ?? 0);
      const avgCoordination = scores.reduce((a, b) => a + b, 0) / n;
      const edges = clusterEdgeCount.get(root) ?? 0;
      const maxPossibleEdges = (n * (n - 1)) / 2;
      const density = maxPossibleEdges > 0 ? edges / maxPossibleEdges : 0;

      return {
        id: root,
        nodeIds: new Set(members),
        nodeCount: n,
        edgeCount: edges,
        avgCoordinationScore: avgCoordination,
        density: Math.min(1, density),
      };
    })
    .sort((a, b) => b.nodeCount - a.nodeCount);

  const clusterCount = clusters.length;
  return { nodeCount, edgeCount, avgWeight, clusterCount, clusters };
}

// ---------------------------------------------------------------------------
// Context value shape
// ---------------------------------------------------------------------------

export interface NetworkContextValue {
  // Filter params
  params: NetworkFilterParams;
  setParams: (p: NetworkFilterParams) => void;

  // Selection state
  selectedNodeId: string | null;
  setSelectedNodeId: (id: string | null) => void;
  selectedCluster: Set<string> | null;
  setSelectedCluster: (c: Set<string> | null) => void;
  multiSelectedNodes: Set<string>;
  hiddenNodes: Set<string>;
  setHiddenNodes: (s: Set<string>) => void;

  // Path state
  pathNodes: Set<string> | null;
  pathEdges: Set<string> | null;

  // Replay state
  replayTo: Date | null;
  setReplayTo: (d: Date | null) => void;

  // Visual state
  animateFlows: boolean;
  setAnimateFlows: (v: boolean) => void;
  hiddenEdgeTypes: Set<EdgeType>;

  // Graph data
  data: NetworkGraphResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  liveGraph: any;

  // Computed values
  filteredData: NetworkGraphResponse | undefined;
  stats: ComputedStats | null;
  earliestTimestamp: Date | null;

  // Graph ref
  graphHandleRef: RefObject<GlobalNetworkGraphHandle>;

  // Interaction handlers
  handleClusterSelect: (nodeIds: Set<string> | null) => void;
  handleToggleEdgeType: (edgeType: EdgeType) => void;
  handleHighlightPath: (nodes: Set<string> | null, edges: Set<string> | null) => void;
  handleNodeSelect: (nodeId: string) => void;
  handleEdgeSelect: (source: string, target: string) => void;
  handleGraphReady: (graph: any) => void;
  handleTimeWindowChange: (window: { from: Date; to: Date }) => void;
  handleToggleNodeSelection: (nodeId: string) => void;
  handleBoxSelect: (nodeIds: string[]) => void;
  handleClearSelection: () => void;
  handleFindConnections: () => void;
  contextMenuActions: ContextMenuAction;
}

const NetworkContext = createContext<NetworkContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function NetworkContextProvider({ children }: { children: ReactNode }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const highlightId = searchParams.get('highlight');

  // Filter params
  const [params, setParams] = useState<NetworkFilterParams>(
    highlightId ? { ...DEFAULT_PARAMS, hours: 24 } : DEFAULT_PARAMS
  );

  // Selection state
  const [selectedCluster, setSelectedCluster] = useState<Set<string> | null>(null);
  const [hiddenEdgeTypes, setHiddenEdgeTypes] = useState<Set<EdgeType>>(new Set());
  const [pathNodes, setPathNodes] = useState<Set<string> | null>(null);
  const [pathEdges, setPathEdges] = useState<Set<string> | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [animateFlows, setAnimateFlows] = useState(false);
  const [liveGraph, setLiveGraph] = useState<any>(null);
  const [hiddenNodes, setHiddenNodes] = useState<Set<string>>(new Set());
  const [multiSelectedNodes, setMultiSelectedNodes] = useState<Set<string>>(new Set());
  const [replayTo, setReplayTo] = useState<Date | null>(null);
  const graphHandleRef = useRef<GlobalNetworkGraphHandle>(null);

  // Query
  const { data, isLoading, isError, error } = useNetworkGraph(params);

  // Auto-select node from ?highlight= URL param
  useEffect(() => {
    if (highlightId && data && !selectedNodeId) {
      const nodeExists = data.nodes.some(
        (n: any) => (n.platform_author_id ?? n.id) === highlightId
      );
      if (nodeExists) {
        setSelectedNodeId(highlightId);
        setSelectedCluster(new Set([highlightId]));
      }
    }
  }, [highlightId, data, selectedNodeId]);

  // Computed: earliest timestamp
  const earliestTimestamp = useMemo(() => {
    if (!data || data.edges.length === 0) return null;
    let min = Infinity;
    for (const edge of data.edges) {
      const ws = edge.window_start;
      if (ws) {
        const t = new Date(ws).getTime();
        if (t < min) min = t;
      }
    }
    return min === Infinity ? null : new Date(min);
  }, [data]);

  // Computed: filtered data (replay)
  const filteredData = useMemo(() => {
    if (!data || !replayTo) return data;
    const cutoff = replayTo.getTime();
    const filteredEdges = data.edges.filter((e) => {
      const ws = e.window_start;
      if (!ws) return true;
      return new Date(ws).getTime() <= cutoff;
    });
    const visibleNodeIds = new Set<string>();
    for (const e of filteredEdges) {
      const src = (e as any).source_platform_author_id ?? e.source;
      const tgt = (e as any).target_platform_author_id ?? e.target;
      visibleNodeIds.add(src);
      visibleNodeIds.add(tgt);
    }
    const filteredNodes = data.nodes.filter((n) => {
      const key = (n as any).platform_author_id ?? n.id;
      return visibleNodeIds.has(key);
    });
    return { nodes: filteredNodes, edges: filteredEdges };
  }, [data, replayTo]);

  // Computed: stats
  const stats = useMemo(() => {
    if (!filteredData) return null;
    return computeStats(filteredData);
  }, [filteredData]);

  // --- Handlers ---

  const handleTimeWindowChange = useCallback((window: { from: Date; to: Date }) => {
    setReplayTo(window.to);
  }, []);

  const handleClusterSelect = useCallback((nodeIds: Set<string> | null) => {
    setSelectedCluster(nodeIds);
  }, []);

  const handleToggleEdgeType = useCallback((edgeType: EdgeType) => {
    setHiddenEdgeTypes((prev) => {
      const next = new Set(prev);
      if (next.has(edgeType)) {
        next.delete(edgeType);
      } else {
        next.add(edgeType);
      }
      return next;
    });
  }, []);

  const handleHighlightPath = useCallback(
    (nodes: Set<string> | null, edges: Set<string> | null) => {
      setPathNodes(nodes);
      setPathEdges(edges);
    },
    []
  );

  const handleGraphReady = useCallback((graph: any) => {
    setLiveGraph(graph);
  }, []);

  const handleNodeSelect = useCallback((nodeId: string) => {
    setSelectedNodeId((prev) => (prev === nodeId ? null : nodeId));
  }, []);

  const handleEdgeSelect = useCallback((source: string, target: string) => {
    setSelectedCluster(new Set([source, target]));
  }, []);

  const handleToggleNodeSelection = useCallback((nodeId: string) => {
    setMultiSelectedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  const handleBoxSelect = useCallback((nodeIds: string[]) => {
    setMultiSelectedNodes((prev) => {
      const next = new Set(prev);
      for (const id of nodeIds) {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleClearSelection = useCallback(() => {
    setMultiSelectedNodes(new Set());
  }, []);

  const handleFindConnections = useCallback(() => {
    setSelectedCluster(multiSelectedNodes.size > 0 ? new Set(multiSelectedNodes) : null);
  }, [multiSelectedNodes]);

  // Context menu actions
  const contextMenuActions: ContextMenuAction = useMemo(
    () => ({
      viewAccount: (nodeId: string) => {
        router.push(`/accounts/${encodeURIComponent(nodeId)}`);
      },
      centerOnNode: (nodeId: string) => {
        const graph = graphHandleRef.current?.getGraph();
        if (!graph || !graph.hasNode(nodeId)) return;
        setSelectedCluster(new Set([nodeId]));
        setSelectedNodeId(nodeId);
      },
      setPathSource: (nodeId: string) => {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('pathFinderSource', nodeId);
        }
        setSelectedNodeId(nodeId);
      },
      highlightNeighborhood: (nodeId: string) => {
        const graph = graphHandleRef.current?.getGraph();
        if (!graph || !graph.hasNode(nodeId)) return;
        const neighbors = new Set<string>([nodeId]);
        graph.forEachNeighbor(nodeId, (neighbor) => {
          neighbors.add(neighbor);
        });
        setSelectedCluster(neighbors);
      },
      copyAccountId: (nodeId: string) => {
        navigator.clipboard.writeText(nodeId);
      },
      hideNode: (nodeId: string) => {
        setHiddenNodes((prev) => {
          const next = new Set(prev);
          next.add(nodeId);
          return next;
        });
      },
    }),
    [router]
  );

  const value = useMemo<NetworkContextValue>(
    () => ({
      params,
      setParams,
      selectedNodeId,
      setSelectedNodeId,
      selectedCluster,
      setSelectedCluster,
      multiSelectedNodes,
      hiddenNodes,
      setHiddenNodes,
      pathNodes,
      pathEdges,
      replayTo,
      setReplayTo,
      animateFlows,
      setAnimateFlows,
      hiddenEdgeTypes,
      data,
      isLoading,
      isError,
      error: error as Error | null,
      liveGraph,
      filteredData,
      stats,
      earliestTimestamp,
      graphHandleRef,
      handleClusterSelect,
      handleToggleEdgeType,
      handleHighlightPath,
      handleNodeSelect,
      handleEdgeSelect,
      handleGraphReady,
      handleTimeWindowChange,
      handleToggleNodeSelection,
      handleBoxSelect,
      handleClearSelection,
      handleFindConnections,
      contextMenuActions,
    }),
    [
      params,
      selectedNodeId,
      selectedCluster,
      multiSelectedNodes,
      hiddenNodes,
      pathNodes,
      pathEdges,
      replayTo,
      animateFlows,
      hiddenEdgeTypes,
      data,
      isLoading,
      isError,
      error,
      liveGraph,
      filteredData,
      stats,
      earliestTimestamp,
      handleClusterSelect,
      handleToggleEdgeType,
      handleHighlightPath,
      handleNodeSelect,
      handleEdgeSelect,
      handleGraphReady,
      handleTimeWindowChange,
      handleToggleNodeSelection,
      handleBoxSelect,
      handleClearSelection,
      handleFindConnections,
      contextMenuActions,
    ]
  );

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useNetworkContext(): NetworkContextValue {
  const ctx = useContext(NetworkContext);
  if (!ctx) throw new Error('useNetworkContext must be used inside <NetworkContextProvider>');
  return ctx;
}
