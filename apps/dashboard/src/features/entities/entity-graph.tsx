/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import MultiGraph from 'graphology';
import type Sigma from 'sigma';
import forceAtlas2 from 'graphology-layout-forceatlas2';
import type { EntityGraphResponse } from './hooks/use-entities';

// --- Entity type color palette ---

export const ENTITY_TYPE_COLORS: Record<string, string> = {
  person: '#06b6d4', // cyan
  organization: '#3b82f6', // blue
  country: '#22c55e', // green
  region: '#10b981', // emerald
  political_bloc: '#a855f7', // purple
  narrative: '#f59e0b', // amber
  event: '#f97316', // orange
  topic: '#ec4899', // pink
  technology: '#6366f1', // indigo
  media: '#ef4444', // red
};

function entityColor(type: string): string {
  return ENTITY_TYPE_COLORS[type] ?? '#6b7280';
}

function entityNodeSize(mentionCount: number): number {
  const base = Math.log2(Math.max(mentionCount, 1) + 1) * 3;
  return Math.max(5, Math.min(28, base + 3));
}

function truncateLabel(label: string, maxLen = 20): string {
  if (label.length <= maxLen) return label;
  return label.slice(0, maxLen - 1) + '\u2026';
}

// --- Build graphology graph from API data ---

function buildEntityGraph(data: EntityGraphResponse): MultiGraph {
  const graph = new MultiGraph({ multi: true });

  for (const node of data.nodes) {
    const nodeId = node.entity_id;
    if (graph.hasNode(nodeId)) continue;
    graph.addNode(nodeId, {
      label: truncateLabel(node.name),
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: entityNodeSize(node.mention_count),
      color: entityColor(node.entity_type),
      entity_type: node.entity_type,
      mention_count: node.mention_count,
      entity_name: node.name,
    });
  }

  for (const edge of data.edges) {
    if (!graph.hasNode(edge.source) || !graph.hasNode(edge.target)) continue;
    const w = typeof edge.weight === 'string' ? parseFloat(edge.weight) : edge.weight;
    graph.addEdge(edge.source, edge.target, {
      weight: w,
      color: '#374151',
      size: Math.max(1, Math.min(5, w * 0.8)),
    });
  }

  if (graph.order > 0) {
    forceAtlas2.assign(graph, {
      iterations: 300,
      settings: {
        gravity: 0.03,
        scalingRatio: 10,
        strongGravityMode: false,
        barnesHutOptimize: graph.order > 80,
        barnesHutTheta: 0.5,
        slowDown: 1,
        adjustSizes: true,
      },
    });
  }

  return graph;
}

// --- Tooltip state ---

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  name: string;
  type: string;
  mentionCount: number;
}

const TOOLTIP_INITIAL: TooltipState = {
  visible: false,
  x: 0,
  y: 0,
  name: '',
  type: '',
  mentionCount: 0,
};

// --- Component ---

interface Props {
  data: EntityGraphResponse;
}

export function EntityGraphInner({ data }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sigmaRef = useRef<Sigma | null>(null);
  const router = useRouter();
  const [tooltip, setTooltip] = useState<TooltipState>(TOOLTIP_INITIAL);

  const handleNodeClick = useCallback(
    (nodeId: string) => {
      router.push(`/entities/${encodeURIComponent(nodeId)}`);
    },
    [router]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (data.nodes.length === 0) return;

    let cancelled = false;
    let dispose: (() => void) | undefined;

    void (async () => {
      // sigma touches WebGL globals at module scope; load it on the client only
      const { default: Sigma } = await import('sigma');
      if (cancelled) return;

      const graph = buildEntityGraph(data);

      // Entrance animation state
      const nodeTargets = new Map<string, { size: number; color: string }>();
      const nodeDelays = new Map<string, number>();
      const maxDelay = 1200;
      let maxDegree = 1;
      graph.forEachNode((node) => {
        const deg = graph.degree(node);
        if (deg > maxDegree) maxDegree = deg;
      });
      graph.forEachNode((node) => {
        const attrs = graph.getNodeAttributes(node);
        const deg = graph.degree(node);
        nodeTargets.set(node, { size: attrs.size as number, color: attrs.color as string });
        const delay = (1 - deg / maxDegree) * maxDelay;
        nodeDelays.set(node, delay);
        graph.setNodeAttribute(node, 'size', 0);
        graph.setNodeAttribute(node, 'color', 'transparent');
        graph.setNodeAttribute(node, '_entranceProgress', 0);
      });

      let entranceComplete = false;
      const entranceStart = performance.now();

      let animFrameId: number;
      function animationLoop(now: number) {
        let needsRefresh = false;

        if (!entranceComplete) {
          const elapsed = now - entranceStart;
          let allDone = true;
          graph.forEachNode((node) => {
            const target = nodeTargets.get(node);
            const delay = nodeDelays.get(node) ?? 0;
            if (!target) return;

            const localElapsed = elapsed - delay;
            if (localElapsed <= 0) {
              allDone = false;
              return;
            }

            const duration = 400;
            const t = Math.min(1, localElapsed / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            const overshoot = t < 1 ? 1 + 0.15 * Math.sin(t * Math.PI) : 1;
            const currentSize = target.size * eased * overshoot;

            graph.setNodeAttribute(node, 'size', currentSize);
            graph.setNodeAttribute(node, '_entranceProgress', eased);

            if (eased > 0) {
              graph.setNodeAttribute(node, 'color', target.color);
            }

            if (t < 1) allDone = false;
          });

          if (allDone && elapsed > maxDelay + 400) {
            entranceComplete = true;
            graph.forEachNode((node) => {
              const target = nodeTargets.get(node);
              if (target) {
                graph.setNodeAttribute(node, 'size', target.size);
                graph.setNodeAttribute(node, 'color', target.color);
                graph.setNodeAttribute(node, '_entranceProgress', 1);
              }
            });
          }
          needsRefresh = true;
        }

        if (needsRefresh) {
          renderer.refresh();
        }

        if (!entranceComplete) {
          animFrameId = requestAnimationFrame(animationLoop);
        }
      }

      const renderer = new Sigma(graph, container, {
        renderEdgeLabels: false,
        defaultEdgeType: 'line',
        defaultEdgeColor: '#1f2937',
        labelColor: { color: '#d1d5db' },
        labelFont: 'JetBrains Mono, Menlo, monospace',
        labelSize: 10,
        labelRenderedSizeThreshold: 10,
        allowInvalidContainer: true,
        zIndex: true,
        nodeReducer: (_node, attrs) => {
          const entranceProgress = (attrs._entranceProgress as number) ?? 1;
          const showLabel = entranceProgress > 0.7;
          if (!showLabel) {
            return { ...attrs, label: '', zIndex: 0 };
          }
          return { ...attrs, zIndex: 0 };
        },
        edgeReducer: (_edge, attrs) => {
          return { ...attrs, type: 'line' };
        },
      });

      animFrameId = requestAnimationFrame(animationLoop);
      sigmaRef.current = renderer;

      // Drag support
      const dragState: { node: string | null; isDragging: boolean } = {
        node: null,
        isDragging: false,
      };

      renderer.on('downNode', ({ node, event }) => {
        dragState.node = node;
        dragState.isDragging = true;
        graph.setNodeAttribute(node, 'highlighted', true);
        renderer.getCamera().disable();
        renderer.getContainer().style.cursor = 'grabbing';
        event.preventSigmaDefault();
      });

      renderer.on('enterNode', () => {
        if (!dragState.isDragging) {
          renderer.getContainer().style.cursor = 'grab';
        }
      });

      renderer.on('leaveNode', () => {
        if (!dragState.isDragging) {
          renderer.getContainer().style.cursor = 'default';
        }
      });

      const handleMouseMove = (e: MouseEvent) => {
        if (!dragState.isDragging || !dragState.node) return;
        const pos = renderer.viewportToGraph({ x: e.offsetX, y: e.offsetY });
        graph.setNodeAttribute(dragState.node, 'x', pos.x);
        graph.setNodeAttribute(dragState.node, 'y', pos.y);
      };

      const handleMouseUp = () => {
        if (!dragState.node) return;
        graph.removeNodeAttribute(dragState.node, 'highlighted');
        dragState.node = null;
        dragState.isDragging = false;
        renderer.getCamera().enable();
        renderer.getContainer().style.cursor = 'default';
      };

      const sigmaContainer = renderer.getContainer();
      sigmaContainer.addEventListener('mousemove', handleMouseMove);
      sigmaContainer.addEventListener('mouseup', handleMouseUp);
      sigmaContainer.addEventListener('mouseleave', handleMouseUp);

      // Hover tooltip
      renderer.on('enterNode', ({ node }) => {
        const nodeAttrs = graph.getNodeAttributes(node);
        const nodeDisplay = renderer.getNodeDisplayData(node);
        if (!nodeDisplay) return;

        const viewportPos = renderer.graphToViewport({ x: nodeDisplay.x, y: nodeDisplay.y });

        setTooltip({
          visible: true,
          x: viewportPos.x,
          y: viewportPos.y - nodeDisplay.size - 10,
          name: nodeAttrs.entity_name ?? node,
          type: nodeAttrs.entity_type ?? 'unknown',
          mentionCount: nodeAttrs.mention_count ?? 0,
        });
      });

      renderer.on('leaveNode', () => {
        setTooltip(TOOLTIP_INITIAL);
      });

      // Click to navigate
      renderer.on('clickNode', ({ node }) => {
        if (dragState.isDragging) return;
        handleNodeClick(node);
      });

      dispose = () => {
        cancelAnimationFrame(animFrameId);
        sigmaContainer.removeEventListener('mousemove', handleMouseMove);
        sigmaContainer.removeEventListener('mouseup', handleMouseUp);
        sigmaContainer.removeEventListener('mouseleave', handleMouseUp);
        renderer.kill();
        sigmaRef.current = null;
      };
    })();

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [data, handleNodeClick]);

  if (data.nodes.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <svg
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-content-muted"
        >
          <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
          <line x1="12" y1="22" x2="12" y2="15.5" />
          <polyline points="22 8.5 12 15.5 2 8.5" />
        </svg>
        <div className="text-center">
          <p className="text-xs font-medium text-content-secondary">No entity data available</p>
          <p className="mt-1 text-xs text-content-muted">
            Adjust filters to surface entity relationships
          </p>
        </div>
      </div>
    );
  }

  const typeBadgeColor = ENTITY_TYPE_COLORS[tooltip.type] ?? '#6b7280';

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" style={{ backgroundColor: '#030712' }} />

      {/* Legend */}
      <div className="pointer-events-none absolute bottom-3 right-3">
        <div className="rounded-lg border border-border/20 bg-surface-card px-3 py-2 backdrop-blur-sm">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-content-muted">
            Entity Types
          </p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            {Object.entries(ENTITY_TYPE_COLORS).map(([type, color]) => (
              <div key={type} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="text-[10px] text-content-secondary capitalize">
                  {type.replace(/_/g, ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Zoom hint */}
      <div className="pointer-events-none absolute bottom-3 left-3">
        <div className="flex items-center gap-3 rounded-lg border border-border/20 bg-surface-card px-3 py-1.5 backdrop-blur-sm">
          <span className="flex items-center gap-1 text-[10px] text-content-muted">
            <kbd className="rounded border border-border/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-content-secondary">
              +
            </kbd>
            <kbd className="rounded border border-border/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-content-secondary">
              -
            </kbd>
            zoom
          </span>
          <span className="text-[10px] text-content-muted">|</span>
          <span className="text-[10px] text-content-muted">click entity to inspect</span>
        </div>
      </div>

      {/* Tooltip */}
      {tooltip.visible && (
        <div
          className="pointer-events-none absolute z-50"
          style={{
            left: tooltip.x,
            top: tooltip.y,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <div className="w-48 rounded-lg border border-border/40 bg-gray-800 p-3 shadow-2xl shadow-black/40">
            <div className="mb-2 flex items-center gap-2">
              <span
                className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-content"
                style={{ backgroundColor: typeBadgeColor }}
              >
                {tooltip.type.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="mb-2 truncate text-xs font-medium text-content">{tooltip.name}</p>
            <div className="flex items-center justify-between border-t border-border/30 pt-2">
              <span className="text-[10px] text-content-muted">Mentions</span>
              <span className="text-xs font-semibold font-mono tabular-nums text-accent">
                {tooltip.mentionCount.toLocaleString()}
              </span>
            </div>
            <div className="mt-1.5 border-t border-border/20 pt-1.5 text-center text-[10px] text-content-muted">
              Click to view details
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
