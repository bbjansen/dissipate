'use client';

import { forwardRef, useRef, useState, useCallback, useImperativeHandle } from 'react';
import { useRouter } from 'next/navigation';
import type MultiGraph from 'graphology';
import type Sigma from 'sigma';
import type { EdgeType } from '../network.constants';
import { CONTEXT_MENU_INITIAL } from '../node-context-menu';
import type { ContextMenuState } from '../node-context-menu';
import type {
  GlobalNetworkGraphHandle,
  GraphProps,
  GraphRefs,
  TooltipState,
  EdgeTooltipState,
} from './types';
import { TOOLTIP_INITIAL, EDGE_TOOLTIP_INITIAL } from './types';
import { useGraphInteraction } from './use-graph-interaction';
import { useGraphSetup } from './use-graph-setup';
import {
  NodeTooltip,
  EdgeTooltipOverlay,
  FlowGlowOverlay,
  SelectionBadge,
  BoxSelectOverlay,
} from './graph-overlay';
import { GraphControls } from './graph-controls';
import { GraphContextMenu } from './graph-context-menu';

function EmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4">
      <svg
        width="56"
        height="56"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-content-muted"
      >
        <circle cx="6" cy="6" r="2.5" />
        <circle cx="18" cy="6" r="2.5" />
        <circle cx="12" cy="18" r="2.5" />
        <line x1="8.2" y1="7" x2="10.5" y2="16" />
        <line x1="15.8" y1="7" x2="13.5" y2="16" />
        <line x1="8.5" y1="6" x2="15.5" y2="6" />
      </svg>
      <div className="text-center">
        <p className="text-xs font-medium text-content-secondary">No network activity detected</p>
        <p className="mt-1 text-xs text-content-muted">
          Adjust filters or expand the time window to surface connections
        </p>
      </div>
    </div>
  );
}

export const GraphRenderer = forwardRef<GlobalNetworkGraphHandle, GraphProps>(
  function GraphRendererInner(props, ref) {
    const {
      data,
      highlightedNodes,
      hiddenEdgeTypes,
      pathNodes,
      pathEdges,
      onNodeSelect,
      animateFlows,
      replayCutoff,
      onGraphReady,
      contextMenuActions,
      hiddenNodes,
      selectedNodes,
      onToggleNodeSelection,
      onBoxSelect,
    } = props;

    const containerRef = useRef<HTMLDivElement | null>(null);
    const sigmaRef = useRef<Sigma | null>(null);
    const graphRef = useRef<MultiGraph | null>(null);
    const dragStateRef = useRef<{ node: string; isDragging: boolean } | null>(null);
    const highlightedNodesRef = useRef<Set<string> | null>(null);
    const hiddenEdgeTypesRef = useRef<Set<EdgeType>>(new Set());
    const pathNodesRef = useRef<Set<string> | null>(null);
    const pathEdgesRef = useRef<Set<string> | null>(null);
    const animateFlowsRef = useRef<boolean>(false);
    const replayCutoffRef = useRef<number | null>(null);
    const hiddenNodesRef = useRef<Set<string> | null>(null);
    const selectedNodesRef = useRef<Set<string> | null>(null);
    const boxSelectRef = useRef<{ startX: number; startY: number; active: boolean } | null>(null);

    const [contextMenu, setContextMenu] = useState<ContextMenuState>(CONTEXT_MENU_INITIAL);
    const [boxRect, setBoxRect] = useState<{ x: number; y: number; w: number; h: number } | null>(
      null
    );
    const router = useRouter();
    const [tooltip, setTooltip] = useState<TooltipState>(TOOLTIP_INITIAL);
    const [edgeTooltip, setEdgeTooltip] = useState<EdgeTooltipState>(EDGE_TOOLTIP_INITIAL);

    useImperativeHandle(
      ref,
      () => ({
        getGraph: () => graphRef.current,
      }),
      []
    );

    const refs: GraphRefs = {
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
    };

    // Keep refs in sync with props for Sigma reducers
    useGraphInteraction(refs, {
      highlightedNodes,
      hiddenEdgeTypes,
      pathNodes,
      pathEdges,
      animateFlows,
      replayCutoff,
      hiddenNodes,
      selectedNodes,
    });

    const handleNodeClick = useCallback(
      (nodeId: string) => {
        router.push(`/accounts/${nodeId}`);
      },
      [router]
    );

    const handleCloseContextMenu = useCallback(() => {
      setContextMenu(CONTEXT_MENU_INITIAL);
    }, []);

    // Set up Sigma instance and all event handlers
    useGraphSetup({
      data,
      refs,
      onGraphReady,
      onNodeClick: handleNodeClick,
      onNodeSelect,
      onToggleNodeSelection,
      onBoxSelect,
      setTooltip,
      setEdgeTooltip,
      setContextMenu,
      setBoxRect,
    });

    if (data.nodes.length === 0) {
      return <EmptyState />;
    }

    return (
      <div className="relative h-full w-full">
        <div ref={containerRef} className="h-full w-full" style={{ backgroundColor: '#030712' }} />
        <FlowGlowOverlay animateFlows={animateFlows} />
        <GraphControls />
        <NodeTooltip tooltip={tooltip} />
        <EdgeTooltipOverlay edgeTooltip={edgeTooltip} />
        <GraphContextMenu
          contextMenuActions={contextMenuActions}
          contextMenu={contextMenu}
          onClose={handleCloseContextMenu}
        />
        <BoxSelectOverlay boxRect={boxRect} />
        <SelectionBadge selectedNodes={selectedNodes} />
      </div>
    );
  }
);

GraphRenderer.displayName = 'GraphRenderer';
