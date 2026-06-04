import type MultiGraph from 'graphology';
import type Sigma from 'sigma';
import { EDGE_COLOR_MAP, EDGE_LABEL_MAP } from '../network.constants';
import type { EdgeType } from '../network.constants';
import {
  EDGE_TOOLTIP_INITIAL,
  TOOLTIP_INITIAL,
  truncateId,
  type EdgeTooltipState,
  type TooltipState,
} from './types';

interface TooltipHandlersContext {
  graph: MultiGraph;
  renderer: Sigma;
  setTooltip: React.Dispatch<React.SetStateAction<TooltipState>>;
  setEdgeTooltip: React.Dispatch<React.SetStateAction<EdgeTooltipState>>;
}

export function attachTooltipHandlers(ctx: TooltipHandlersContext) {
  const { graph, renderer, setTooltip, setEdgeTooltip } = ctx;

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
      automationScore: (nodeAttrs.automation_score as number) ?? 0,
      coordinationScore: (nodeAttrs.coordination_score as number) ?? 0,
      observationCount: (nodeAttrs.observation_count as number) ?? 0,
      platform: (nodeAttrs.platform as string) ?? 'unknown',
    });
  });

  renderer.on('leaveNode', () => {
    setTooltip(TOOLTIP_INITIAL);
  });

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
      weight: (edgeAttrs.weight as number) ?? 0,
      sourceLabel: truncateId(source, 20),
      targetLabel: truncateId(target, 20),
      color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
    });
  });

  renderer.on('leaveEdge', () => {
    setEdgeTooltip(EDGE_TOOLTIP_INITIAL);
  });
}
