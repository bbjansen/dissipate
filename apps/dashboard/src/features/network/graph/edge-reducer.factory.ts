import type MultiGraph from 'graphology';
import type { Attributes } from 'graphology-types';
import type { EdgeDisplayData } from 'sigma/types';
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP } from '../network.constants';
import type { EdgeType } from '../network.constants';
import type { GraphRefs } from './types';

interface EdgeReducerContext {
  graph: MultiGraph;
  refs: GraphRefs;
  getFlowOffset: () => number;
}

export function createEdgeReducer(
  ctx: EdgeReducerContext
): (edge: string, attrs: Attributes) => Partial<EdgeDisplayData> {
  const { graph, refs, getFlowOffset } = ctx;

  return function edgeReducer(edge: string, attrs: Attributes): Partial<EdgeDisplayData> {
    const domainType = (attrs.edgeType ?? attrs.type) as EdgeType;
    const baseColor = (attrs.color as string) ?? EDGE_COLOR_MAP[domainType] ?? '#374151';
    const baseSize = Math.max(1, (attrs.size as number) ?? EDGE_THICKNESS_MAP[domainType] ?? 2);

    const hn = refs.hiddenNodesRef.current;
    if (hn && hn.size > 0) {
      const src = graph.source(edge);
      const tgt = graph.target(edge);
      if (hn.has(src) || hn.has(tgt)) {
        return { ...attrs, hidden: true, color: 'transparent', size: 0 };
      }
    }

    const cutoff = refs.replayCutoffRef.current;
    if (cutoff !== null) {
      const ws = (attrs._windowStart as number) ?? 0;
      if (ws > cutoff) {
        return { ...attrs, hidden: true, color: 'transparent', size: 0 };
      }
    }

    if (refs.hiddenEdgeTypesRef.current.has(domainType)) {
      return { ...attrs, type: 'line', color: 'transparent', size: 0, hidden: true };
    }

    const pe = refs.pathEdgesRef.current;
    if (pe) {
      if (pe.has(edge)) {
        return {
          ...attrs,
          type: 'line',
          color: '#22d3ee',
          size: Math.max(4, baseSize * 1.8),
          zIndex: 2,
        };
      }
      return { ...attrs, type: 'line', color: baseColor + '15', size: baseSize * 0.4 };
    }

    const hl = refs.highlightedNodesRef.current;
    if (hl) {
      const src = graph.source(edge);
      const tgt = graph.target(edge);
      if (!hl.has(src) || !hl.has(tgt)) {
        return { ...attrs, type: 'line', color: baseColor + '1A', size: baseSize * 0.5 };
      }
    }

    if (refs.animateFlowsRef.current) {
      const w = (attrs.weight as number) ?? 0;
      const phase = getFlowOffset() * 0.08 + w * 8;
      const pulse = 0.5 + 0.5 * Math.sin(phase);

      const r = parseInt(baseColor.slice(1, 3), 16);
      const g = parseInt(baseColor.slice(3, 5), 16);
      const b = parseInt(baseColor.slice(5, 7), 16);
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
        size: baseSize * sizeMult,
      };
    }

    return { ...attrs, type: 'line', color: baseColor, size: baseSize };
  };
}
