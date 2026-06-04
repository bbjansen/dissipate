/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import MultiGraph from 'graphology';
import forceAtlas2 from 'graphology-layout-forceatlas2';
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP } from '../network.constants';
import type { EdgeType } from '../network.constants';
import type { NetworkGraphResponse } from '../hooks/use-network-graph';
import { nodeColor, nodeSize, isHighThreat, truncateId } from './types';

export function buildGraph(data: NetworkGraphResponse): MultiGraph {
  const graph = new MultiGraph({ multi: true });

  for (const node of data.nodes) {
    const aScore = node.automation_score ?? 0;
    const cScore = node.coordination_score ?? 0;
    const obs = node.observation_count ?? 0;
    const nodeKey = (node as any).platform_author_id ?? node.id;
    if (graph.hasNode(nodeKey)) continue;
    graph.addNode(nodeKey, {
      label: truncateId(nodeKey),
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: 5, // placeholder -- recalculated after edges
      color: nodeColor(aScore, cScore),
      automation_score: aScore,
      coordination_score: cScore,
      observation_count: obs,
      platform: node.platform ?? 'unknown',
      highThreat: isHighThreat(aScore, cScore),
    });
  }

  for (const edge of data.edges) {
    const source = (edge as any).source_platform_author_id ?? edge.source;
    const target = (edge as any).target_platform_author_id ?? edge.target;
    const edgeType = ((edge as any).edge_type ?? edge.type) as EdgeType;
    if (!graph.hasNode(source) || !graph.hasNode(target)) continue;
    const w = typeof edge.weight === 'string' ? parseFloat(edge.weight) : edge.weight;
    const baseSize = EDGE_THICKNESS_MAP[edgeType] ?? 2;
    const ws = (edge as any).window_start;
    graph.addEdge(source, target, {
      type: 'line',
      edgeType,
      weight: w,
      color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
      size: baseSize * Math.max(0.5, Math.min(2.5, w)),
      _windowStart: ws ? new Date(ws).getTime() : 0,
    });
  }

  // Recalculate node sizes now that degree is known
  graph.forEachNode((node) => {
    const attrs = graph.getNodeAttributes(node);
    const degree = graph.degree(node);
    graph.setNodeAttribute(
      node,
      'size',
      nodeSize(attrs.coordination_score ?? 0, attrs.observation_count ?? 0, degree)
    );
  });

  if (graph.order > 0) {
    forceAtlas2.assign(graph, {
      iterations: 300,
      settings: {
        gravity: 0.02,
        scalingRatio: 8,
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
