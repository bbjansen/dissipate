/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import MultiGraph from 'graphology';
import type { EdgeType } from './network.constants';
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP } from './network.constants';

export interface GraphNodeDto {
  id: string;
  pseudonym: string;
  coordination_score: number;
  automation_score: number;
  platform: string;
}

export type NodeDto = GraphNodeDto;

export interface EdgeDto {
  id: string;
  source: string;
  target: string;
  type: EdgeType;
  weight: number;
}

export interface GraphDto {
  nodes: GraphNodeDto[];
  edges: EdgeDto[];
}

function threatColor(aScore: number, cScore: number): string {
  const t = Math.max(aScore, cScore);
  if (t >= 0.85) return '#dc2626';
  if (t >= 0.7) return '#ef4444';
  if (t >= 0.5) return '#f97316';
  if (t >= 0.3) return '#eab308';
  return '#22c55e';
}

export function buildGraphologyGraph(dto: GraphDto): MultiGraph {
  const graph = new MultiGraph({ multi: true });
  for (const node of dto.nodes) {
    const a = node.automation_score ?? 0;
    const c = node.coordination_score ?? 0;
    graph.addNode(node.id, {
      label: node.pseudonym,
      pseudonym: node.pseudonym,
      coordination_score: c,
      automation_score: a,
      platform: node.platform,
      color: threatColor(a, c),
      size: 5, // recalculated after edges
      highThreat: Math.max(a, c) >= 0.6,
    });
  }
  for (const edge of dto.edges) {
    const w = typeof edge.weight === 'string' ? parseFloat(edge.weight as any) : edge.weight;
    const edgeType = edge.type as EdgeType;
    graph.addEdgeWithKey(edge.id, edge.source, edge.target, {
      type: edgeType,
      weight: w,
      color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
      size: (EDGE_THICKNESS_MAP[edgeType] ?? 2) * Math.max(0.5, Math.min(2, w)),
    });
  }
  // Degree-aware node sizing
  graph.forEachNode((node) => {
    const attrs = graph.getNodeAttributes(node);
    const degree = graph.degree(node);
    const cScore = attrs.coordination_score ?? 0;
    const size = Math.max(5, Math.min(24, cScore * 10 + degree * 1.5 + 4));
    graph.setNodeAttribute(node, 'size', size);
  });
  return graph;
}
