/* eslint-disable @typescript-eslint/no-explicit-any, jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions, max-lines, max-params, react-hooks/exhaustive-deps -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo, useRef, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import type MultiGraph from 'graphology';
import MultiGraphConstructor from 'graphology';
import forceAtlas2 from 'graphology-layout-forceatlas2';
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP, EDGE_LABEL_MAP } from './network.constants';
import type { EdgeType } from './network.constants';

interface NeighborInfo {
  id: string;
  label: string;
  platform: string;
  edgeType: string;
  weight: number;
}

interface NodeDetails {
  id: string;
  label: string;
  platform: string;
  automationScore: number;
  coordinationScore: number;
  observationCount: number;
  degree: number;
  neighbors: NeighborInfo[];
  twoHopCount: number;
  clusteringCoefficient: number;
}

interface Props {
  graph: MultiGraph | null;
  nodeId: string;
  onClose: () => void;
}

function computeNodeDetails(graph: MultiGraph, nodeId: string): NodeDetails | null {
  if (!graph.hasNode(nodeId)) return null;

  const attrs = graph.getNodeAttributes(nodeId);
  const label = (attrs.label as string) ?? nodeId;
  const platform = (attrs.platform as string) ?? 'unknown';
  const automationScore = (attrs.automation_score as number) ?? 0;
  const coordinationScore = (attrs.coordination_score as number) ?? 0;
  const observationCount = (attrs.observation_count as number) ?? 0;
  const degree = graph.degree(nodeId);

  // 1-hop neighbors with edge info
  const neighborMap = new Map<string, NeighborInfo>();
  graph.forEachEdge(nodeId, (_edge, edgeAttrs, source, target) => {
    const neighborId = source === nodeId ? target : source;
    if (neighborMap.has(neighborId)) return;
    const nAttrs = graph.getNodeAttributes(neighborId);
    neighborMap.set(neighborId, {
      id: neighborId,
      label: (nAttrs.label as string) ?? neighborId,
      platform: (nAttrs.platform as string) ?? 'unknown',
      edgeType:
        EDGE_LABEL_MAP[edgeAttrs.type as EdgeType] ?? (edgeAttrs.type as string) ?? 'unknown',
      weight: (edgeAttrs.weight as number) ?? 0,
    });
  });
  const neighbors = Array.from(neighborMap.values()).sort((a, b) => b.weight - a.weight);

  // 2-hop neighbors count (unique nodes 2 hops away, not in 1-hop)
  const oneHopSet = new Set(neighbors.map((n) => n.id));
  oneHopSet.add(nodeId);
  const twoHopSet = new Set<string>();
  for (const n of neighbors) {
    graph.forEachNeighbor(n.id, (neighbor) => {
      if (!oneHopSet.has(neighbor) && !twoHopSet.has(neighbor)) {
        twoHopSet.add(neighbor);
      }
    });
  }

  // Local clustering coefficient
  let clusteringCoefficient = 0;
  if (neighbors.length >= 2) {
    let triangles = 0;
    const neighborIds = neighbors.map((n) => n.id);
    const neighborSet = new Set(neighborIds);
    for (let i = 0; i < neighborIds.length; i++) {
      for (let j = i + 1; j < neighborIds.length; j++) {
        if (
          graph.hasEdge(neighborIds[i], neighborIds[j]) ||
          graph.hasEdge(neighborIds[j], neighborIds[i])
        ) {
          triangles++;
        }
      }
    }
    const possiblePairs = (neighborSet.size * (neighborSet.size - 1)) / 2;
    clusteringCoefficient = possiblePairs > 0 ? triangles / possiblePairs : 0;
  }

  return {
    id: nodeId,
    label,
    platform,
    automationScore,
    coordinationScore,
    observationCount,
    degree,
    neighbors,
    twoHopCount: twoHopSet.size,
    clusteringCoefficient,
  };
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(value * 100);
  const barColor = value >= 0.6 ? '#ef4444' : value >= 0.3 ? '#eab308' : '#22c55e';
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 text-[10px] text-content-muted">{label}</span>
      <div className="h-[1.5px] flex-1 overflow-hidden rounded-full bg-gray-800">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>
      <span className="w-8 text-right text-[10px] font-mono tabular-nums text-content">
        {value.toFixed(2)}
      </span>
    </div>
  );
}

function MiniEgoGraph({
  graph,
  nodeId,
  onNodeClick,
}: {
  graph: MultiGraph;
  nodeId: string;
  onNodeClick?: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !graph || !graph.hasNode(nodeId)) return;
    if (typeof window === 'undefined') return;

    // Build ego subgraph
    const ego = new MultiGraphConstructor({ multi: true });
    const centerAttrs = graph.getNodeAttributes(nodeId);
    ego.addNode(nodeId, {
      label: centerAttrs.label ?? nodeId,
      x: 0,
      y: 0,
      size: 10,
      color: '#22d3ee',
    });

    const neighborIds: string[] = [];
    graph.forEachNeighbor(nodeId, (neighbor) => {
      if (!ego.hasNode(neighbor)) {
        const nAttrs = graph.getNodeAttributes(neighbor);
        ego.addNode(neighbor, {
          label: nAttrs.label ?? neighbor,
          x: 0,
          y: 0,
          size: 6,
          color: (nAttrs.color as string) ?? '#6b7280',
        });
        neighborIds.push(neighbor);
      }
    });

    // Add edges between center and neighbors
    graph.forEachEdge(nodeId, (_edge, edgeAttrs, source, target) => {
      const neighborId = source === nodeId ? target : source;
      if (ego.hasNode(neighborId)) {
        const edgeType = edgeAttrs.type as EdgeType;
        ego.addEdge(nodeId, neighborId, {
          type: edgeType,
          weight: edgeAttrs.weight ?? 1,
          color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
          size: Math.max(1, (EDGE_THICKNESS_MAP[edgeType] ?? 2) * 0.6),
        });
      }
    });

    // Add edges between neighbors
    for (let i = 0; i < neighborIds.length; i++) {
      for (let j = i + 1; j < neighborIds.length; j++) {
        graph.forEachEdge(neighborIds[i], (_edge, edgeAttrs, source, target) => {
          if (
            (source === neighborIds[i] && target === neighborIds[j]) ||
            (source === neighborIds[j] && target === neighborIds[i])
          ) {
            if (!ego.hasEdge(source, target) && !ego.hasEdge(target, source)) {
              const edgeType = edgeAttrs.type as EdgeType;
              ego.addEdge(source, target, {
                type: edgeType,
                weight: edgeAttrs.weight ?? 1,
                color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
                size: Math.max(1, (EDGE_THICKNESS_MAP[edgeType] ?? 2) * 0.4),
              });
            }
          }
        });
      }
    }

    // Assign random positions and run layout
    ego.forEachNode((node) => {
      ego.setNodeAttribute(node, 'x', Math.random() * 50);
      ego.setNodeAttribute(node, 'y', Math.random() * 50);
    });

    if (ego.order > 1) {
      forceAtlas2.assign(ego, {
        iterations: 150,
        settings: {
          gravity: 0.08,
          scalingRatio: 4,
          adjustSizes: true,
        },
      });
    }

    let renderer: any = null;
    let cancelled = false;
    (async () => {
      // sigma touches WebGL globals at module scope; load it on the client only
      const { default: Sigma } = await import('sigma');
      if (cancelled || !container.isConnected) return;
      renderer = new Sigma(ego, container, {
        renderEdgeLabels: false,
        defaultEdgeType: 'line',
        defaultEdgeColor: '#1f2937',
        labelColor: { color: '#d1d5db' },
        labelFont: 'JetBrains Mono, Menlo, monospace',
        labelSize: 9,
        labelRenderedSizeThreshold: 6,
        allowInvalidContainer: true,
      });

      // Interactive mode: click nodes to trigger callback
      if (onNodeClick) {
        renderer.on('clickNode', ({ node }: { node: string }) => {
          onNodeClick(node);
        });
        if (renderer) {
          renderer.on('enterNode', () => {
            renderer.getContainer().style.cursor = 'pointer';
          });
          renderer.on('leaveNode', () => {
            renderer.getContainer().style.cursor = 'default';
          });
        }
      }
    })();

    return () => {
      cancelled = true;
      renderer?.kill();
    };
  }, [graph, nodeId]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full rounded-md border border-border/30"
      style={{ backgroundColor: '#0a0f1a' }}
    />
  );
}

export function NeighborhoodPanel({ graph, nodeId, onClose }: Props) {
  const router = useRouter();
  const [egoExpanded, setEgoExpanded] = useState(false);
  const [showAllNeighbors, setShowAllNeighbors] = useState(false);
  const details = useMemo(() => {
    if (!graph) return null;
    return computeNodeDetails(graph, nodeId);
  }, [graph, nodeId]);

  if (!details) {
    return (
      <div className="h-full p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs text-content-muted">Node not found</span>
          <button type="button" onClick={onClose} className="text-content-muted hover:text-white">
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            >
              <path d="M3 3l8 8M11 3l-8 8" />
            </svg>
          </button>
        </div>
      </div>
    );
  }

  const PLATFORM_COLORS: Record<string, string> = {
    twitter: '#1d9bf0',
    x: '#1d9bf0',
    facebook: '#1877f2',
    instagram: '#e4405f',
    reddit: '#ff4500',
    telegram: '#26a5e4',
    tiktok: '#ff0050',
    youtube: '#ff0000',
    mastodon: '#6364ff',
    threads: '#000000',
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/30 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-cyan-500/10">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-accent"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
            </svg>
          </div>
          <span className="truncate text-xs font-semibold text-content">Neighborhood</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-content-muted transition-colors hover:bg-gray-800 hover:text-white"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <path d="M3 3l8 8M11 3l-8 8" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {/* Node identity */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span
              className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-content"
              style={{
                backgroundColor: PLATFORM_COLORS[details.platform.toLowerCase()] ?? '#6b7280',
              }}
            >
              {details.platform}
            </span>
            <button
              type="button"
              onClick={() => router.push(`/accounts/${encodeURIComponent(details.id)}` as any)}
              className="truncate text-xs font-medium text-accent transition-colors hover:text-cyan-300 hover:underline"
              title="View account details"
            >
              {details.label}
            </button>
          </div>

          {/* Scores */}
          <div className="space-y-1.5">
            <ScoreBar label="Automation" value={details.automationScore} />
            <ScoreBar label="Coordination" value={details.coordinationScore} />
          </div>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md bg-white/[0.02] px-2.5 py-2">
            <span className="block text-[10px] text-content-muted">Observations</span>
            <span className="text-xs font-bold font-mono tabular-nums text-content">
              {details.observationCount.toLocaleString()}
            </span>
          </div>
          <div className="rounded-md bg-white/[0.02] px-2.5 py-2">
            <span className="block text-[10px] text-content-muted">Degree</span>
            <span className="text-xs font-bold font-mono tabular-nums text-accent">
              {details.degree}
            </span>
          </div>
          <div className="rounded-md bg-white/[0.02] px-2.5 py-2">
            <span className="block text-[10px] text-content-muted">2-Hop Reach</span>
            <span className="text-xs font-bold font-mono tabular-nums text-amber-400">
              {details.twoHopCount}
            </span>
          </div>
          <div className="rounded-md bg-white/[0.02] px-2.5 py-2">
            <span className="block text-[10px] text-content-muted">Clustering</span>
            <span className="text-xs font-bold font-mono tabular-nums text-emerald-400">
              {details.clusteringCoefficient.toFixed(3)}
            </span>
          </div>
        </div>

        {/* Ego graph — inline preview + fullscreen modal */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <h4 className="text-[10px] font-semibold uppercase tracking-widest text-content-muted">
              Ego Graph
            </h4>
            <button
              type="button"
              onClick={() => setEgoExpanded(true)}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-content-muted transition-colors hover:bg-gray-800 hover:text-white"
            >
              <svg
                width="10"
                height="10"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M15 3h6m0 0v6m0-6l-7 7M9 21H3m0 0v-6m0 6l7-7" />
              </svg>
              Fullscreen
            </button>
          </div>
          {graph && !egoExpanded && (
            <div className="h-48">
              <MiniEgoGraph graph={graph} nodeId={nodeId} />
            </div>
          )}
        </div>

        {/* Fullscreen ego graph modal — portaled to body to escape sidebar stacking context */}
        {egoExpanded &&
          graph &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm"
              onClick={() => setEgoExpanded(false)}
            >
              <div
                className="relative h-[80vh] w-[80vw] rounded-xl border border-border/50 bg-surface shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal header */}
                <div className="flex items-center justify-between border-b border-border/50 px-5 py-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-cyan-500/10">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="text-accent"
                      >
                        <circle cx="12" cy="12" r="3" />
                        <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
                      </svg>
                    </div>
                    <span className="text-xs font-semibold text-content">
                      Ego Network -- {details.label}
                    </span>
                    <span className="rounded bg-gray-800 px-2 py-0.5 text-[10px] text-content-secondary">
                      {details.degree} connections
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEgoExpanded(false)}
                    className="rounded-md p-1.5 text-content-muted transition-colors hover:bg-gray-800 hover:text-white"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    >
                      <path d="M4 4l8 8M12 4l-8 8" />
                    </svg>
                  </button>
                </div>
                {/* Full-size ego graph — click nodes to navigate to account page */}
                <div className="h-[calc(100%-48px)]">
                  <MiniEgoGraph
                    graph={graph}
                    nodeId={nodeId}
                    onNodeClick={(id) => router.push(`/accounts/${encodeURIComponent(id)}` as any)}
                  />
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* 1-hop neighbors */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <h4 className="text-[10px] font-semibold uppercase tracking-widest text-content-muted">
              Direct Neighbors
            </h4>
            <span className="rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-medium text-content-secondary">
              {details.neighbors.length}
            </span>
          </div>
          <div
            className={`space-y-1 overflow-y-auto pr-1 ${showAllNeighbors ? 'max-h-[600px]' : 'max-h-80'}`}
          >
            {details.neighbors.map((neighbor) => (
              <button
                type="button"
                key={neighbor.id}
                onClick={() => router.push(`/accounts/${encodeURIComponent(neighbor.id)}` as any)}
                className="flex w-full items-center gap-2 rounded-md bg-white/[0.02] px-2.5 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
              >
                <span className="truncate text-[11px] font-mono text-accent hover:underline">
                  {neighbor.label}
                </span>
                <span className="ml-auto shrink-0 rounded bg-gray-700/60 px-1.5 py-0.5 text-[10px] text-content-secondary">
                  {neighbor.edgeType}
                </span>
                <span className="shrink-0 text-[10px] font-semibold tabular-nums text-amber-400">
                  {neighbor.weight.toFixed(2)}
                </span>
              </button>
            ))}
          </div>
          {details.neighbors.length > 10 && (
            <button
              type="button"
              onClick={() => setShowAllNeighbors((v) => !v)}
              className="mt-1 w-full rounded-md py-1 text-center text-[10px] text-content-muted transition-colors hover:bg-gray-800/40 hover:text-white"
            >
              {showAllNeighbors ? 'Show fewer' : `Show all ${details.neighbors.length} neighbors`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
