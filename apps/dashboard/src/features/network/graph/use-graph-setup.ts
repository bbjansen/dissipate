import { useEffect } from 'react';
import type MultiGraph from 'graphology';
import type { NetworkGraphResponse } from '../hooks/use-network-graph';
import type { EdgeTooltipState, GraphRefs, TooltipState } from './types';
import { buildGraph } from './use-graph-data';
import type { ContextMenuState } from '../node-context-menu';
import { initEntranceAnimation, stepEntranceAnimation } from './entrance-animation.helper';
import { createEdgeReducer } from './edge-reducer.factory';
import { createNodeReducer } from './node-reducer.factory';
import { createDragHandlers } from './drag-handlers.factory';
import { attachTooltipHandlers } from './tooltip-handlers.factory';
import { createBoxSelectHandlers } from './box-select-handlers.factory';
import { createClickHandlers } from './click-handlers.factory';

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
  const { containerRef, sigmaRef, graphRef } = refs;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (data.nodes.length === 0) return;

    const graph = buildGraph(data);
    graphRef.current = graph;
    onGraphReady?.(graph);

    const entrance = initEntranceAnimation(graph);
    let pulsePhase = 0;
    let flowOffset = 0;
    let animFrameId: number;

    const edgeReducer = createEdgeReducer({
      graph,
      refs,
      getFlowOffset: () => flowOffset,
    });
    const nodeReducer = createNodeReducer({
      graph,
      refs,
      getPulsePhase: () => pulsePhase,
    });

    // sigma touches WebGL globals at module scope; load it on the client only
    let cancelled = false;
    let dispose: (() => void) | undefined;

    void (async () => {
      const { default: Sigma } = await import('sigma');
      if (cancelled) return;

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
        edgeReducer,
        nodeReducer,
      });

      function animationLoop(now: number) {
        stepEntranceAnimation(graph, entrance, now);
        pulsePhase = (pulsePhase + 0.03) % (Math.PI * 2);
        if (refs.animateFlowsRef.current) {
          flowOffset = (flowOffset + 0.3) % 100;
        }
        renderer.refresh();
        animFrameId = requestAnimationFrame(animationLoop);
      }

      animFrameId = requestAnimationFrame(animationLoop);
      sigmaRef.current = renderer;

      const drag = createDragHandlers({ graph, renderer, refs });
      drag.attach();

      attachTooltipHandlers({ graph, renderer, setTooltip, setEdgeTooltip });

      const click = createClickHandlers({
        graph,
        renderer,
        refs,
        onNodeClick,
        onNodeSelect,
        onToggleNodeSelection,
        setContextMenu,
      });
      click.attach();

      const box = createBoxSelectHandlers({
        graph,
        renderer,
        refs,
        setBoxRect,
        onBoxSelect,
      });
      box.attach();

      dispose = () => {
        cancelAnimationFrame(animFrameId);
        drag.detach();
        click.detach();
        box.detach();
        renderer.kill();
        sigmaRef.current = null;
        graphRef.current = null;
      };
    })();

    return () => {
      cancelled = true;
      dispose?.();
      graphRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- effect intentionally depends only on data + click identity; ref-backed state is read inside via refs
  }, [data, onNodeClick]);
}
