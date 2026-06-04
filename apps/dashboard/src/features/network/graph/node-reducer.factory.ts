import type MultiGraph from 'graphology';
import type { Attributes } from 'graphology-types';
import type { NodeDisplayData } from 'sigma/types';
import type { GraphRefs } from './types';

interface NodeReducerContext {
  graph: MultiGraph;
  refs: GraphRefs;
  getPulsePhase: () => number;
}

// Sigma's NodeDisplayData type does not include the custom borderColor /
// borderSize fields used by the graph renderer; we widen the return so the
// reducer can include them while still satisfying Sigma's signature.
type NodeReducerReturn = Partial<NodeDisplayData> & Record<string, unknown>;

export function createNodeReducer(
  ctx: NodeReducerContext
): (node: string, attrs: Attributes) => Partial<NodeDisplayData> {
  const { graph, refs, getPulsePhase } = ctx;

  return function nodeReducer(node: string, attrs: Attributes): Partial<NodeDisplayData> {
    const ht = attrs.highThreat as boolean;
    const isDragged = attrs.highlighted as boolean;
    const entranceProgress = (attrs._entranceProgress as number) ?? 1;

    const cutoff = refs.replayCutoffRef.current;
    if (cutoff !== null) {
      let hasVisibleEdge = false;
      graph.forEachEdge(node, (_e, ea) => {
        if (hasVisibleEdge) return;
        const ws = (ea._windowStart as number) ?? 0;
        if (ws <= cutoff) hasVisibleEdge = true;
      });
      if (!hasVisibleEdge) {
        return { ...attrs, hidden: true, label: '' } as NodeReducerReturn;
      }
    }

    const hn = refs.hiddenNodesRef.current;
    if (hn && hn.has(node)) {
      return { ...attrs, hidden: true, label: '' } as NodeReducerReturn;
    }

    const showLabel = entranceProgress > 0.7;

    const sn = refs.selectedNodesRef.current;
    const isSelected = sn && sn.size > 0 && sn.has(node);
    const hasSelection = sn && sn.size > 0;

    const pn = refs.pathNodesRef.current;
    if (pn) {
      if (pn.has(node)) {
        return {
          ...attrs,
          color: '#22d3ee',
          size: Math.max(10, (attrs.size as number) * 1.3),
          borderColor: '#06b6d4',
          borderSize: 3,
          zIndex: 3,
        } as NodeReducerReturn;
      }
      return {
        ...attrs,
        color: (attrs.color as string) + '15',
        label: '',
        zIndex: 0,
      } as NodeReducerReturn;
    }

    const hl = refs.highlightedNodesRef.current;
    const dimmed = hl ? !hl.has(node) : false;

    if (dimmed) {
      return {
        ...attrs,
        color: (attrs.color as string) + '1A',
        label: '',
        zIndex: 0,
      } as NodeReducerReturn;
    }

    if (isDragged) {
      return {
        ...attrs,
        size: (attrs.size as number) * 1.15,
        zIndex: 2,
        borderColor: '#22d3ee',
        borderSize: 3,
        color: attrs.color,
      } as NodeReducerReturn;
    }

    if (!showLabel) {
      return { ...attrs, label: '', zIndex: 0 } as NodeReducerReturn;
    }

    if (hasSelection && !isDragged) {
      if (isSelected) {
        return {
          ...attrs,
          borderColor: '#22d3ee',
          borderSize: 3,
          zIndex: 2,
        } as NodeReducerReturn;
      }
      return {
        ...attrs,
        color: (attrs.color as string) + '40',
        label: '',
        zIndex: 0,
      } as NodeReducerReturn;
    }

    const pulsePhase = getPulsePhase();

    if (refs.animateFlowsRef.current) {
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
      } as NodeReducerReturn;
    }

    if (!ht) return { ...attrs, zIndex: 0 } as NodeReducerReturn;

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
      } as NodeReducerReturn;
    }

    const pulse = Math.sin(pulsePhase) * 0.15 + 1.0;
    return {
      ...attrs,
      size: baseSize * pulse,
      zIndex: 1,
      borderColor: baseColor,
      borderSize: 2,
    } as NodeReducerReturn;
  };
}
