import type MultiGraph from 'graphology';

export interface EntranceTarget {
  size: number;
  color: string;
}

export interface EntranceState {
  nodeTargets: Map<string, EntranceTarget>;
  nodeDelays: Map<string, number>;
  maxDelay: number;
  entranceStart: number;
  entranceComplete: boolean;
}

export const ENTRANCE_MAX_DELAY_MS = 1500;
export const ENTRANCE_DURATION_MS = 400;

export function initEntranceAnimation(graph: MultiGraph): EntranceState {
  const nodeTargets = new Map<string, EntranceTarget>();
  const nodeDelays = new Map<string, number>();
  let maxDegree = 1;
  graph.forEachNode((node) => {
    const deg = graph.degree(node);
    if (deg > maxDegree) maxDegree = deg;
  });
  graph.forEachNode((node) => {
    const attrs = graph.getNodeAttributes(node);
    const deg = graph.degree(node);
    nodeTargets.set(node, {
      size: attrs.size as number,
      color: attrs.color as string,
    });
    const normalizedDeg = deg / maxDegree;
    const delay = (1 - normalizedDeg) * ENTRANCE_MAX_DELAY_MS;
    nodeDelays.set(node, delay);
    graph.setNodeAttribute(node, 'size', 0);
    graph.setNodeAttribute(node, 'color', 'transparent');
    graph.setNodeAttribute(node, '_entranceProgress', 0);
  });

  return {
    nodeTargets,
    nodeDelays,
    maxDelay: ENTRANCE_MAX_DELAY_MS,
    entranceStart: performance.now(),
    entranceComplete: false,
  };
}

export function stepEntranceAnimation(
  graph: MultiGraph,
  state: EntranceState,
  now: number
): boolean {
  if (state.entranceComplete) return false;

  const elapsed = now - state.entranceStart;
  let allDone = true;
  graph.forEachNode((node) => {
    const target = state.nodeTargets.get(node);
    const delay = state.nodeDelays.get(node) ?? 0;
    if (!target) return;

    const localElapsed = elapsed - delay;
    if (localElapsed <= 0) {
      allDone = false;
      return;
    }

    const t = Math.min(1, localElapsed / ENTRANCE_DURATION_MS);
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

  if (allDone && elapsed > state.maxDelay + ENTRANCE_DURATION_MS) {
    state.entranceComplete = true;
    graph.forEachNode((node) => {
      const target = state.nodeTargets.get(node);
      if (target) {
        graph.setNodeAttribute(node, 'size', target.size);
        graph.setNodeAttribute(node, 'color', target.color);
        graph.setNodeAttribute(node, '_entranceProgress', 1);
      }
    });
  }

  return true;
}
