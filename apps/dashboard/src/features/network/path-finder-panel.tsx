/* eslint-disable jsx-a11y/label-has-associated-control, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import type MultiGraph from 'graphology';

/** BFS shortest path — no external dependency needed */
function bfsShortestPath(graph: MultiGraph, source: string, target: string): string[] | null {
  if (source === target) return [source];
  const visited = new Set<string>([source]);
  const prev = new Map<string, string>();
  const queue = [source];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const neighbor of graph.neighbors(current)) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      prev.set(neighbor, current);
      if (neighbor === target) {
        const path: string[] = [target];
        let node = target;
        while (prev.has(node)) {
          node = prev.get(node)!;
          path.unshift(node);
        }
        return path;
      }
      queue.push(neighbor);
    }
  }
  return null;
}

function edgesBetweenPath(graph: MultiGraph, nodePath: string[]): string[] {
  const edges: string[] = [];
  for (let i = 0; i < nodePath.length - 1; i++) {
    const edge =
      graph.edge(nodePath[i], nodePath[i + 1]) ?? graph.edge(nodePath[i + 1], nodePath[i]);
    if (edge) edges.push(edge);
  }
  return edges;
}

interface PathResult {
  nodePath: string[];
  edgePath: string[];
  hopCount: number;
  totalWeight: number;
  intermediateNodes: { id: string; label: string; platform: string }[];
}

interface Props {
  /** The live graphology instance backing the Sigma renderer */
  graph: MultiGraph | null;
  /**
   * Callback to apply path highlight. Receives the set of node IDs on the
   * path and the set of edge keys, or null to clear.
   */
  onHighlightPath: (pathNodes: Set<string> | null, pathEdges: Set<string> | null) => void;
}

function useNodeSearch(graph: MultiGraph | null, query: string): string[] {
  return useMemo(() => {
    if (!graph || query.length < 2) return [];
    const q = query.toLowerCase();
    const results: string[] = [];
    graph.forEachNode((node) => {
      const label = (graph.getNodeAttribute(node, 'label') as string) ?? '';
      const pseudonym = (graph.getNodeAttribute(node, 'pseudonym') as string) ?? label;
      if (
        label.toLowerCase().includes(q) ||
        pseudonym.toLowerCase().includes(q) ||
        node.toLowerCase().includes(q)
      ) {
        results.push(node);
      }
      if (results.length >= 20) return false;
    });
    return results;
  }, [graph, query]);
}

function DropdownList({
  items,
  graph,
  onSelect,
}: {
  items: string[];
  graph: MultiGraph;
  onSelect: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-48 overflow-y-auto rounded-md border border-border/50 bg-gray-800 shadow-lg">
      {items.map((id) => {
        const label = (graph.getNodeAttribute(id, 'label') as string) ?? id;
        const platform = (graph.getNodeAttribute(id, 'platform') as string) ?? '';
        return (
          <li key={id}>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(id);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors hover:bg-white/[0.04]"
            >
              <span className="truncate font-mono text-content">{label}</span>
              {platform && (
                <span className="shrink-0 rounded bg-gray-700/60 px-1.5 py-0.5 text-[10px] uppercase text-content-secondary">
                  {platform}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function PathFinderPanel({ graph, onHighlightPath }: Props) {
  const [collapsed, setCollapsed] = useState(true);
  const [sourceQuery, setSourceQuery] = useState('');
  const [targetQuery, setTargetQuery] = useState('');
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [sourceFocused, setSourceFocused] = useState(false);
  const [targetFocused, setTargetFocused] = useState(false);
  const [pathResult, setPathResult] = useState<PathResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sourceRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<HTMLInputElement>(null);

  const sourceResults = useNodeSearch(graph, sourceId ? '' : sourceQuery);
  const targetResults = useNodeSearch(graph, targetId ? '' : targetQuery);

  const handleSelectSource = useCallback(
    (id: string) => {
      if (!graph) return;
      setSourceId(id);
      const label = (graph.getNodeAttribute(id, 'label') as string) ?? id;
      setSourceQuery(label);
      setSourceFocused(false);
    },
    [graph]
  );

  const handleSelectTarget = useCallback(
    (id: string) => {
      if (!graph) return;
      setTargetId(id);
      const label = (graph.getNodeAttribute(id, 'label') as string) ?? id;
      setTargetQuery(label);
      setTargetFocused(false);
    },
    [graph]
  );

  const handleFindPath = useCallback(() => {
    setError(null);
    setPathResult(null);

    if (!graph) {
      setError('No graph data available');
      return;
    }
    if (!sourceId || !targetId) {
      setError('Select both a source and target account');
      return;
    }
    if (!graph.hasNode(sourceId) || !graph.hasNode(targetId)) {
      setError('One or both accounts are not in the current graph');
      return;
    }
    if (sourceId === targetId) {
      setError('Source and target must be different accounts');
      return;
    }

    const nodePath = bfsShortestPath(graph, sourceId, targetId);
    if (!nodePath) {
      setError('No path exists between these accounts in the current graph');
      onHighlightPath(null, null);
      return;
    }

    const edgePath = edgesBetweenPath(graph, nodePath);

    let totalWeight = 0;
    for (const edgeKey of edgePath) {
      const w = graph.getEdgeAttribute(edgeKey, 'weight') as number;
      totalWeight += typeof w === 'number' ? w : 0;
    }

    const intermediateNodes = nodePath.slice(1, -1).map((id) => ({
      id,
      label: (graph.getNodeAttribute(id, 'label') as string) ?? id,
      platform: (graph.getNodeAttribute(id, 'platform') as string) ?? 'unknown',
    }));

    const result: PathResult = {
      nodePath,
      edgePath,
      hopCount: nodePath.length - 1,
      totalWeight,
      intermediateNodes,
    };

    setPathResult(result);
    onHighlightPath(new Set(nodePath), new Set(edgePath));
  }, [graph, sourceId, targetId, onHighlightPath]);

  const handleClear = useCallback(() => {
    setSourceQuery('');
    setTargetQuery('');
    setSourceId(null);
    setTargetId(null);
    setPathResult(null);
    setError(null);
    onHighlightPath(null, null);
  }, [onHighlightPath]);

  // Clear highlight on unmount
  useEffect(() => {
    return () => onHighlightPath(null, null);
  }, [onHighlightPath]);

  return (
    <div>
      {/* Header toggle */}
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0 text-accent"
        >
          <path d="M3 12h4l3-9 4 18 3-9h4" />
        </svg>
        <span className="text-xs font-semibold text-content">Path Finder</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`ml-auto text-content-muted transition-transform ${collapsed ? '' : 'rotate-180'}`}
        >
          <path d="M3 4.5l3 3 3-3" />
        </svg>
      </button>

      {!collapsed && (
        <div className="space-y-3 border-t border-border/30 px-4 py-3">
          {/* Source input */}
          <div className="relative">
            <label className="mb-1 block text-[10px] font-medium uppercase tracking-widest text-content-muted">
              Source account
            </label>
            <input
              ref={sourceRef}
              type="text"
              value={sourceQuery}
              onChange={(e) => {
                setSourceQuery(e.target.value);
                setSourceId(null);
              }}
              onFocus={() => setSourceFocused(true)}
              onBlur={() => setTimeout(() => setSourceFocused(false), 150)}
              placeholder="Search by pseudonym..."
              className="w-full rounded-md border border-border/50 bg-gray-800/60 px-3 py-1.5 text-xs text-content placeholder-content-muted focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            />
            {sourceId && (
              <span className="absolute right-2 top-[26px] text-[10px] text-emerald-400">
                Selected
              </span>
            )}
            {sourceFocused && graph && (
              <DropdownList items={sourceResults} graph={graph} onSelect={handleSelectSource} />
            )}
          </div>

          {/* Target input */}
          <div className="relative">
            <label className="mb-1 block text-[10px] font-medium uppercase tracking-widest text-content-muted">
              Target account
            </label>
            <input
              ref={targetRef}
              type="text"
              value={targetQuery}
              onChange={(e) => {
                setTargetQuery(e.target.value);
                setTargetId(null);
              }}
              onFocus={() => setTargetFocused(true)}
              onBlur={() => setTimeout(() => setTargetFocused(false), 150)}
              placeholder="Search by pseudonym..."
              className="w-full rounded-md border border-border/50 bg-gray-800/60 px-3 py-1.5 text-xs text-content placeholder-content-muted focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            />
            {targetId && (
              <span className="absolute right-2 top-[26px] text-[10px] text-emerald-400">
                Selected
              </span>
            )}
            {targetFocused && graph && (
              <DropdownList items={targetResults} graph={graph} onSelect={handleSelectTarget} />
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFindPath}
              disabled={!sourceId || !targetId}
              className="flex items-center gap-1.5 rounded-md bg-cyan-600/80 px-3 py-1.5 text-xs font-medium text-content transition-all hover:bg-cyan-500/80 disabled:cursor-not-allowed disabled:opacity-40"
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
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              Find Path
            </button>
            {(pathResult || sourceId || targetId) && (
              <button
                type="button"
                onClick={handleClear}
                className="flex items-center gap-1 rounded-md border border-border/50 px-3 py-1.5 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-white"
              >
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 10 10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                >
                  <path d="M2 2l6 6M8 2l-6 6" />
                </svg>
                Clear
              </button>
            )}
          </div>

          {/* Error message */}
          {error && (
            <div className="rounded-md bg-red-900/20 px-3 py-2 text-xs text-red-400">{error}</div>
          )}

          {/* Path result */}
          {pathResult && (
            <div className="space-y-2 rounded-md border border-cyan-500/20 bg-cyan-500/5 px-3 py-2.5">
              {/* Stats row */}
              <div className="flex items-center gap-4">
                <div className="flex flex-col">
                  <span className="text-[10px] text-content-muted">Hops</span>
                  <span className="text-xs font-bold tabular-nums text-accent">
                    {pathResult.hopCount}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-content-muted">Total weight</span>
                  <span className="text-xs font-bold tabular-nums text-amber-400">
                    {pathResult.totalWeight.toFixed(3)}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-content-muted">Path nodes</span>
                  <span className="text-xs font-bold tabular-nums text-content">
                    {pathResult.nodePath.length}
                  </span>
                </div>
              </div>

              {/* Intermediate nodes */}
              {pathResult.intermediateNodes.length > 0 && (
                <div>
                  <span className="mb-1 block text-[10px] font-medium uppercase tracking-widest text-content-muted">
                    Intermediate nodes
                  </span>
                  <div className="space-y-1">
                    {pathResult.intermediateNodes.map((node, i) => (
                      <div
                        key={node.id}
                        className="flex items-center gap-2 rounded bg-gray-800/40 px-2 py-1"
                      >
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 text-[9px] font-bold text-accent">
                          {i + 1}
                        </span>
                        <span className="truncate font-mono text-[11px] text-content">
                          {node.label}
                        </span>
                        <span className="ml-auto shrink-0 rounded bg-gray-700/60 px-1.5 py-0.5 text-[10px] uppercase text-content-secondary">
                          {node.platform}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Full path chain */}
              <div>
                <span className="mb-1 block text-[10px] font-medium uppercase tracking-widest text-content-muted">
                  Full path
                </span>
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  {pathResult.nodePath.map((id, i) => {
                    const label = (graph?.getNodeAttribute(id, 'label') as string) ?? id;
                    return (
                      <span key={id} className="flex items-center gap-1">
                        <span className="font-mono text-cyan-300">{label}</span>
                        {i < pathResult.nodePath.length - 1 && (
                          <svg
                            width="12"
                            height="8"
                            viewBox="0 0 12 8"
                            className="shrink-0 text-content-muted"
                          >
                            <path
                              d="M0 4h9M7 1l3 3-3 3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
