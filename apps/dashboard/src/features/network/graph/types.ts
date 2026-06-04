/* eslint-disable @typescript-eslint/no-unused-vars -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import type MultiGraph from 'graphology';
import type Sigma from 'sigma';
import type { EdgeType } from '../network.constants';
import type { NetworkGraphResponse } from '../hooks/use-network-graph';
import type { ContextMenuAction, ContextMenuState } from '../node-context-menu';

export interface GlobalNetworkGraphHandle {
  getGraph: () => MultiGraph | null;
}

export interface GraphProps {
  data: NetworkGraphResponse;
  highlightedNodes?: Set<string> | null;
  hiddenEdgeTypes?: Set<EdgeType>;
  /** Set of node IDs on a highlighted path (bright cyan) */
  pathNodes?: Set<string> | null;
  /** Set of edge keys on a highlighted path (thick cyan) */
  pathEdges?: Set<string> | null;
  /** Called when a node is selected in the graph */
  onNodeSelect?: (nodeId: string) => void;
  /** Whether to animate flow dashes on high-weight edges */
  animateFlows?: boolean;
  /** Replay cutoff timestamp -- edges after this are hidden via reducer (no rebuild) */
  replayCutoff?: Date | null;
  /** Called when the graphology instance is ready */
  onGraphReady?: (graph: MultiGraph) => void;
  /** Context menu action callbacks for right-click on nodes */
  contextMenuActions?: ContextMenuAction;
  /** Set of node IDs hidden via "Hide Node" in context menu */
  hiddenNodes?: Set<string> | null;
  /** Set of multi-selected node IDs (displayed with cyan border ring) */
  selectedNodes?: Set<string> | null;
  /** Callback when shift-clicking a node to toggle its selection */
  onToggleNodeSelection?: (nodeId: string) => void;
  /** Callback for box selection -- receives array of node IDs within the rectangle */
  onBoxSelect?: (nodeIds: string[]) => void;
}

export interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  label: string;
  automationScore: number;
  coordinationScore: number;
  observationCount: number;
  platform: string;
}

export const TOOLTIP_INITIAL: TooltipState = {
  visible: false,
  x: 0,
  y: 0,
  label: '',
  automationScore: 0,
  coordinationScore: 0,
  observationCount: 0,
  platform: '',
};

export interface EdgeTooltipState {
  visible: boolean;
  x: number;
  y: number;
  edgeType: string;
  weight: number;
  sourceLabel: string;
  targetLabel: string;
  color: string;
}

export const EDGE_TOOLTIP_INITIAL: EdgeTooltipState = {
  visible: false,
  x: 0,
  y: 0,
  edgeType: '',
  weight: 0,
  sourceLabel: '',
  targetLabel: '',
  color: '',
};

export interface GraphRefs {
  containerRef: React.RefObject<HTMLDivElement | null>;
  sigmaRef: React.MutableRefObject<Sigma | null>;
  graphRef: React.MutableRefObject<MultiGraph | null>;
  dragStateRef: React.MutableRefObject<{ node: string; isDragging: boolean } | null>;
  highlightedNodesRef: React.MutableRefObject<Set<string> | null>;
  hiddenEdgeTypesRef: React.MutableRefObject<Set<EdgeType>>;
  pathNodesRef: React.MutableRefObject<Set<string> | null>;
  pathEdgesRef: React.MutableRefObject<Set<string> | null>;
  animateFlowsRef: React.MutableRefObject<boolean>;
  replayCutoffRef: React.MutableRefObject<number | null>;
  hiddenNodesRef: React.MutableRefObject<Set<string> | null>;
  selectedNodesRef: React.MutableRefObject<Set<string> | null>;
  boxSelectRef: React.MutableRefObject<{ startX: number; startY: number; active: boolean } | null>;
}

// --- Utility functions ---

export function nodeColor(automationScore: number, coordinationScore: number): string {
  const threat = Math.max(automationScore, coordinationScore);
  if (threat >= 0.85) return '#dc2626';
  if (threat >= 0.7) return '#ef4444';
  if (threat >= 0.5) return '#f97316';
  if (threat >= 0.3) return '#eab308';
  return '#22c55e';
}

export function nodeSize(
  coordinationScore: number,
  observationCount: number,
  degree: number
): number {
  const scoreComponent = coordinationScore * 12;
  const obsComponent = Math.min(Math.log2(observationCount + 1) * 2, 8);
  const degreeComponent = Math.min(degree * 1.5, 10);
  return Math.max(5, Math.min(28, scoreComponent + obsComponent + degreeComponent + 3));
}

export function isHighThreat(aScore: number, cScore: number): boolean {
  return Math.max(aScore, cScore) >= 0.6;
}

export function truncateId(id: string, maxLen = 16): string {
  if (id.length <= maxLen) return id;
  return id.slice(0, maxLen - 1) + '\u2026';
}

export const PLATFORM_COLORS: Record<string, string> = {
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

export function platformBadgeColor(platform: string): string {
  const key = platform.toLowerCase();
  return PLATFORM_COLORS[key] ?? '#6b7280';
}

export function scoreThreatLevel(score: number): {
  label: string;
  color: string;
} {
  if (score < 0.3) return { label: 'Low', color: 'text-emerald-400' };
  if (score <= 0.6) return { label: 'Medium', color: 'text-amber-400' };
  return { label: 'High', color: 'text-red-400' };
}
