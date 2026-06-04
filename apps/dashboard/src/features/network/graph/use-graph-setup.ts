/* eslint-disable @typescript-eslint/no-unused-vars, max-lines, react-hooks/exhaustive-deps -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { useEffect, useRef } from 'react';
import type MultiGraph from 'graphology';
import Sigma from 'sigma';
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP } from '../network.constants';
import type { EdgeType } from '../network.constants';
import type { NetworkGraphResponse } from '../hooks/use-network-graph';
import type { GraphRefs, TooltipState, EdgeTooltipState } from './types';
import { TOOLTIP_INITIAL, EDGE_TOOLTIP_INITIAL, truncateId } from './types';
import { EDGE_LABEL_MAP } from '../network.constants';
import { buildGraph } from './use-graph-data';
import type { ContextMenuState } from '../node-context-menu';

interface UseGraphSetupArgs {
  data: NetworkGraphResponse;
  refs: GraphRefs;
  onGraphReady?: (graph: MultiGraph) => void;
  onNodeClick: (nodeId: string) => void;
  onNodeSelect?: (nodeId: string) => void;
  onToggleNodeSelection?: (nodeId: string) => void;
  onBoxSelect?: (nodeIds: string[]) => void;
  setTooltip: React.Dispatch<React.SetStateAction<TooltipState>>;
  setEdgeTooltip: React.Dispatch<React.SetStateAction<EdgeTooltipState>>;
  setContextMenu: React.Dispatch<React.SetStateAction<ContextMenuState>>;
  setBoxRect: React.Dispatch<
    React.SetStateAction<{ x: number; y: number; w: number; h: number } | null>
  >;
}

export function useGraphSetup({
  data,
  refs,
  onGraphReady,
  onNodeClick,
  onNodeSelect,
  onToggleNodeSelection,
  onBoxSelect,
  setTooltip,
  setEdgeTooltip,
  setContextMenu,
  setBoxRect,
}: UseGraphSetupArgs) {
  const {
    containerRef,
    sigmaRef,
    graphRef,
    dragStateRef,
    highlightedNodesRef,
    hiddenEdgeTypesRef,
    pathNodesRef,
    pathEdgesRef,
    animateFlowsRef,
    replayCutoffRef,
    hiddenNodesRef,
    selectedNodesRef,
    boxSelectRef,
  } = refs;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (data.nodes.length === 0) return;

    const graph = buildGraph(data);
    graphRef.current = graph;
    onGraphReady?.(graph);

    // ----- Entrance animation state -----
    const nodeTargets = new Map<string, { size: number; color: string }>();
    const nodeDelays = new Map<string, number>();
    const maxDelay = 1500;
    let maxDegree = 1;
    graph.forEachNode((node) => {
      const deg = graph.degree(node);
      if (deg > maxDegree) maxDegree = deg;
    });
    graph.forEachNode((node) => {
      const attrs = graph.getNodeAttributes(node);
      const deg = graph.degree(node);
      nodeTargets.set(node, { size: attrs.size as number, color: attrs.color as string });
      const normalizedDeg = deg / maxDegree;
      const delay = (1 - normalizedDeg) * maxDelay;
      nodeDelays.set(node, delay);
      graph.setNodeAttribute(node, 'size', 0);
      graph.setNodeAttribute(node, 'color', 'transparent');
      graph.setNodeAttribute(node, '_entranceProgress', 0);
    });

    let entranceComplete = false;
    const entranceStart = performance.now();

    let pulsePhase = 0;
    let flowOffset = 0;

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
          const overshoot = t < 1 ? 1 + 0.2 * Math.sin(t * Math.PI) : 1;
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

      pulsePhase = (pulsePhase + 0.03) % (Math.PI * 2);
      needsRefresh = true;

      if (animateFlowsRef.current) {
        flowOffset = (flowOffset + 0.3) % 100;
      }

      if (needsRefresh) {
        renderer.refresh();
      }

      animFrameId = requestAnimationFrame(animationLoop);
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
      enableEdgeEvents: true,
      edgeReducer: (edge, attrs) => {
        const domainType = (attrs.edgeType ?? attrs.type) as EdgeType;
        const color = attrs.color ?? EDGE_COLOR_MAP[domainType] ?? '#374151';
        const size = Math.max(1, attrs.size ?? EDGE_THICKNESS_MAP[domainType] ?? 2);

        const hn = hiddenNodesRef.current;
        if (hn && hn.size > 0) {
          const src = graph.source(edge);
          const tgt = graph.target(edge);
          if (hn.has(src) || hn.has(tgt)) {
            return { ...attrs, hidden: true, color: 'transparent', size: 0 };
          }
        }

        const cutoff = replayCutoffRef.current;
        if (cutoff !== null) {
          const ws = (attrs._windowStart as number) ?? 0;
          if (ws > cutoff) {
            return { ...attrs, hidden: true, color: 'transparent', size: 0 };
          }
        }

        if (hiddenEdgeTypesRef.current.has(domainType)) {
          return { ...attrs, type: 'line', color: 'transparent', size: 0, hidden: true };
        }

        const pe = pathEdgesRef.current;
        if (pe) {
          if (pe.has(edge)) {
            return {
              ...attrs,
              type: 'line',
              color: '#22d3ee',
              size: Math.max(4, size * 1.8),
              zIndex: 2,
            };
          }
          return { ...attrs, type: 'line', color: color + '15', size: size * 0.4 };
        }

        const hl = highlightedNodesRef.current;
        if (hl) {
          const src = graph.source(edge);
          const tgt = graph.target(edge);
          if (!hl.has(src) || !hl.has(tgt)) {
            return { ...attrs, type: 'line', color: color + '1A', size: size * 0.5 };
          }
        }

        if (animateFlowsRef.current) {
          const w = (attrs.weight as number) ?? 0;
          const phase = flowOffset * 0.08 + w * 8;
          const pulse = 0.5 + 0.5 * Math.sin(phase);

          const r = parseInt(color.slice(1, 3), 16);
          const g = parseInt(color.slice(3, 5), 16);
          const b = parseInt(color.slice(5, 7), 16);
          const brighten = pulse * 0.3;
          const lr = Math.min(255, Math.round(r + (255 - r) * brighten));
          const lg = Math.min(255, Math.round(g + (255 - g) * brighten));
          const lb = Math.min(255, Math.round(b + (255 - b) * brighten));
          const alpha = 0.5 + 0.5 * pulse;
          const sizeMult = 1.0 + pulse * 0.4 * Math.min(w, 1);

          return {
            ...attrs,
            type: 'line',
            color: `rgba(${lr},${lg},${lb},${alpha})`,
            size: size * sizeMult,
          };
        }

        return { ...attrs, type: 'line', color, size };
      },
      nodeReducer: (node, attrs) => {
        const ht = attrs.highThreat as boolean;
        const isDragged = attrs.highlighted as boolean;
        const entranceProgress = (attrs._entranceProgress as number) ?? 1;

        const cutoff = replayCutoffRef.current;
        if (cutoff !== null) {
          let hasVisibleEdge = false;
          graph.forEachEdge(node, (_e, ea) => {
            if (hasVisibleEdge) return;
            const ws = (ea._windowStart as number) ?? 0;
            if (ws <= cutoff) hasVisibleEdge = true;
          });
          if (!hasVisibleEdge) {
            return { ...attrs, hidden: true, label: '' };
          }
        }

        const hn = hiddenNodesRef.current;
        if (hn && hn.has(node)) {
          return { ...attrs, hidden: true, label: '' };
        }

        const showLabel = entranceProgress > 0.7;

        const sn = selectedNodesRef.current;
        const isSelected = sn && sn.size > 0 && sn.has(node);
        const hasSelection = sn && sn.size > 0;

        const pn = pathNodesRef.current;
        if (pn) {
          if (pn.has(node)) {
            return {
              ...attrs,
              color: '#22d3ee',
              size: Math.max(10, (attrs.size as number) * 1.3),
              borderColor: '#06b6d4',
              borderSize: 3,
              zIndex: 3,
            };
          }
          return {
            ...attrs,
            color: (attrs.color as string) + '15',
            label: '',
            zIndex: 0,
          };
        }

        const hl = highlightedNodesRef.current;
        const dimmed = hl ? !hl.has(node) : false;

        if (dimmed) {
          return {
            ...attrs,
            color: (attrs.color as string) + '1A',
            label: '',
            zIndex: 0,
          };
        }

        if (isDragged) {
          return {
            ...attrs,
            size: (attrs.size as number) * 1.15,
            zIndex: 2,
            borderColor: '#22d3ee',
            borderSize: 3,
            color: attrs.color,
          };
        }

        if (!showLabel) {
          return { ...attrs, label: '', zIndex: 0 };
        }

        if (hasSelection && !isDragged) {
          if (isSelected) {
            return {
              ...attrs,
              borderColor: '#22d3ee',
              borderSize: 3,
              zIndex: 2,
            };
          }
          return {
            ...attrs,
            color: (attrs.color as string) + '40',
            label: '',
            zIndex: 0,
          };
        }

        if (animateFlowsRef.current) {
          const baseSize = attrs.size as number;
          const baseColor = attrs.color as string;
          const degree = graph.degree(node);
          const nodePulse = 0.5 + 0.5 * Math.sin(pulsePhase * 0.8 + degree * 0.2);
          return {
            ...attrs,
            size: baseSize,
            borderColor:
              baseColor +
              Math.round(nodePulse * 30 + 10)
                .toString(16)
                .padStart(2, '0'),
            borderSize: baseSize * 0.4 * nodePulse,
            zIndex: ht ? 1 : 0,
          };
        }

        if (!ht) return { ...attrs, zIndex: 0 };

        const coordScore = (attrs.coordination_score as number) ?? 0;
        const baseSize = attrs.size as number;
        const baseColor = attrs.color as string;

        if (coordScore > 0.7) {
          const glowPulse = 1.5 + 0.5 * (0.5 + 0.5 * Math.sin(pulsePhase));
          const glowSize = baseSize * glowPulse;

          return {
            ...attrs,
            size: baseSize,
            zIndex: 1,
            borderColor: baseColor + '33',
            borderSize: glowSize - baseSize,
          };
        }

        const pulse = Math.sin(pulsePhase) * 0.15 + 1.0;
        return {
          ...attrs,
          size: baseSize * pulse,
          zIndex: 1,
          borderColor: baseColor,
          borderSize: 2,
        };
      },
    });

    animFrameId = requestAnimationFrame(animationLoop);
    sigmaRef.current = renderer;

    // --- Node drag support ---
    renderer.on('downNode', ({ node, event }) => {
      dragStateRef.current = { node, isDragging: true };
      graph.setNodeAttribute(node, 'highlighted', true);
      renderer.getCamera().disable();
      renderer.getContainer().style.cursor = 'grabbing';
      event.preventSigmaDefault();
    });

    renderer.on('enterNode', () => {
      if (!dragStateRef.current?.isDragging) {
        renderer.getContainer().style.cursor = 'grab';
      }
    });

    renderer.on('leaveNode', () => {
      if (!dragStateRef.current?.isDragging) {
        renderer.getContainer().style.cursor = 'default';
      }
    });

    const handleMouseMove = (e: MouseEvent) => {
      const drag = dragStateRef.current;
      if (!drag?.isDragging) return;
      const pos = renderer.viewportToGraph({ x: e.offsetX, y: e.offsetY });
      graph.setNodeAttribute(drag.node, 'x', pos.x);
      graph.setNodeAttribute(drag.node, 'y', pos.y);
    };

    const handleMouseUp = () => {
      const drag = dragStateRef.current;
      if (!drag) return;
      graph.removeNodeAttribute(drag.node, 'highlighted');
      dragStateRef.current = null;
      renderer.getCamera().enable();
      renderer.getContainer().style.cursor = 'default';
    };

    const sigmaContainer = renderer.getContainer();
    sigmaContainer.addEventListener('mousemove', handleMouseMove);
    sigmaContainer.addEventListener('mouseup', handleMouseUp);
    sigmaContainer.addEventListener('mouseleave', handleMouseUp);

    // --- Hover tooltip ---
    renderer.on('enterNode', ({ node }) => {
      const nodeAttrs = graph.getNodeAttributes(node);
      const nodeDisplay = renderer.getNodeDisplayData(node);
      if (!nodeDisplay) return;

      const viewportPos = renderer.graphToViewport({ x: nodeDisplay.x, y: nodeDisplay.y });

      setTooltip({
        visible: true,
        x: viewportPos.x,
        y: viewportPos.y - nodeDisplay.size - 10,
        label: truncateId(node, 24),
        automationScore: nodeAttrs.automation_score ?? 0,
        coordinationScore: nodeAttrs.coordination_score ?? 0,
        observationCount: nodeAttrs.observation_count ?? 0,
        platform: nodeAttrs.platform ?? 'unknown',
      });
    });

    renderer.on('leaveNode', () => {
      setTooltip(TOOLTIP_INITIAL);
    });

    // --- Edge hover tooltip ---
    renderer.on('enterEdge', ({ edge, event }) => {
      const edgeAttrs = graph.getEdgeAttributes(edge);
      const source = graph.source(edge);
      const target = graph.target(edge);
      const edgeType = edgeAttrs.type as EdgeType;

      const mouseEvent = event.original as MouseEvent;
      const containerRect = renderer.getContainer().getBoundingClientRect();

      setEdgeTooltip({
        visible: true,
        x: mouseEvent.clientX - containerRect.left,
        y: mouseEvent.clientY - containerRect.top - 12,
        edgeType: EDGE_LABEL_MAP[edgeType] ?? edgeType,
        weight: edgeAttrs.weight ?? 0,
        sourceLabel: truncateId(source, 20),
        targetLabel: truncateId(target, 20),
        color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
      });
    });

    renderer.on('leaveEdge', () => {
      setEdgeTooltip(EDGE_TOOLTIP_INITIAL);
    });

    // --- Click to navigate or select ---
    renderer.on('clickNode', ({ node, event }) => {
      if (dragStateRef.current?.isDragging) return;
      const mouseEvent = event.original as MouseEvent;
      if (mouseEvent.shiftKey && onToggleNodeSelection) {
        onToggleNodeSelection(node);
        return;
      }
      if (onNodeSelect) {
        onNodeSelect(node);
      } else {
        onNodeClick(node);
      }
    });

    // --- Right-click context menu ---
    renderer.on('rightClickNode', ({ node, event }) => {
      const mouseEvent = event.original as MouseEvent;
      mouseEvent.preventDefault();
      const containerRect = sigmaContainer.getBoundingClientRect();
      const nodeAttrs = graph.getNodeAttributes(node);
      setContextMenu({
        visible: true,
        x: mouseEvent.clientX - containerRect.left,
        y: mouseEvent.clientY - containerRect.top,
        nodeId: node,
        nodeLabel: (nodeAttrs.label as string) ?? node,
      });
    });

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    sigmaContainer.addEventListener('contextmenu', handleContextMenu);

    // --- Box selection (Shift+drag on empty space) ---
    const handleBoxMouseDown = (e: MouseEvent) => {
      if (!e.shiftKey || e.button !== 0) return;
      let clickedNode = false;
      const clickX = e.offsetX;
      const clickY = e.offsetY;
      graph.forEachNode((node) => {
        if (clickedNode) return;
        const display = renderer.getNodeDisplayData(node);
        if (!display || display.hidden) return;
        const vp = renderer.graphToViewport({ x: display.x, y: display.y });
        const dist = Math.sqrt((vp.x - clickX) ** 2 + (vp.y - clickY) ** 2);
        if (dist <= display.size + 4) clickedNode = true;
      });
      if (clickedNode) return;
      boxSelectRef.current = { startX: e.offsetX, startY: e.offsetY, active: true };
      e.preventDefault();
    };

    const handleBoxMouseMove = (e: MouseEvent) => {
      const bs = boxSelectRef.current;
      if (!bs?.active) return;
      const x = Math.min(bs.startX, e.offsetX);
      const y = Math.min(bs.startY, e.offsetY);
      const w = Math.abs(e.offsetX - bs.startX);
      const h = Math.abs(e.offsetY - bs.startY);
      setBoxRect({ x, y, w, h });
    };

    const handleBoxMouseUp = (e: MouseEvent) => {
      const bs = boxSelectRef.current;
      if (!bs?.active) return;
      boxSelectRef.current = null;

      const x1 = Math.min(bs.startX, e.offsetX);
      const y1 = Math.min(bs.startY, e.offsetY);
      const x2 = Math.max(bs.startX, e.offsetX);
      const y2 = Math.max(bs.startY, e.offsetY);

      if (x2 - x1 > 5 && y2 - y1 > 5 && onBoxSelect) {
        const selectedIds: string[] = [];
        graph.forEachNode((node) => {
          const display = renderer.getNodeDisplayData(node);
          if (!display || display.hidden) return;
          const vp = renderer.graphToViewport({ x: display.x, y: display.y });
          if (vp.x >= x1 && vp.x <= x2 && vp.y >= y1 && vp.y <= y2) {
            selectedIds.push(node);
          }
        });
        if (selectedIds.length > 0) {
          onBoxSelect(selectedIds);
        }
      }
      setBoxRect(null);
    };

    sigmaContainer.addEventListener('mousedown', handleBoxMouseDown);
    sigmaContainer.addEventListener('mousemove', handleBoxMouseMove);
    sigmaContainer.addEventListener('mouseup', handleBoxMouseUp);

    return () => {
      cancelAnimationFrame(animFrameId);
      sigmaContainer.removeEventListener('mousemove', handleMouseMove);
      sigmaContainer.removeEventListener('mouseup', handleMouseUp);
      sigmaContainer.removeEventListener('mouseleave', handleMouseUp);
      sigmaContainer.removeEventListener('contextmenu', handleContextMenu);
      sigmaContainer.removeEventListener('mousedown', handleBoxMouseDown);
      sigmaContainer.removeEventListener('mousemove', handleBoxMouseMove);
      sigmaContainer.removeEventListener('mouseup', handleBoxMouseUp);
      renderer.kill();
      sigmaRef.current = null;
      graphRef.current = null;
    };
  }, [data, onNodeClick]);
}
