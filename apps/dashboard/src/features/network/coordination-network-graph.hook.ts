import { useEffect, useRef } from 'react';
import type Sigma from 'sigma';
import forceAtlas2 from 'graphology-layout-forceatlas2';
import { buildGraphologyGraph, type GraphDto } from './network.util';
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP } from './network.constants';
import type { EdgeType } from './network.constants';

interface Options {
  containerRef: React.RefObject<HTMLDivElement | null>;
  dto: GraphDto;
  onNodeSelect?: (nodeId: string) => void;
}

export function useCoordinationGraph({ containerRef, dto, onNodeSelect }: Options) {
  const sigmaRef = useRef<Sigma | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const graph = buildGraphologyGraph(dto);

    if (graph.order === 0) return;

    graph.forEachNode((node) => {
      graph.setNodeAttribute(node, 'x', Math.random() * 100);
      graph.setNodeAttribute(node, 'y', Math.random() * 100);
    });
    forceAtlas2.assign(graph, {
      iterations: 200,
      settings: {
        gravity: 0.03,
        scalingRatio: 6,
        adjustSizes: true,
      },
    });

    // sigma touches WebGL globals at module scope; load it on the client only
    let cancelled = false;
    let dispose: (() => void) | undefined;

    void (async () => {
      const { default: Sigma } = await import('sigma');
      if (cancelled) return;

      let pulsePhase = 0;

      const sigma = new Sigma(graph, container, {
        allowInvalidContainer: true,
        renderEdgeLabels: false,
        defaultEdgeType: 'line',
        defaultEdgeColor: '#374151',
        labelColor: { color: '#d1d5db' },
        labelFont: 'JetBrains Mono, Menlo, monospace',
        labelSize: 10,
        labelRenderedSizeThreshold: 10,
        edgeReducer: (_edge, attrs) => {
          const domainType = attrs.type as EdgeType;
          return {
            ...attrs,
            type: 'line',
            color: EDGE_COLOR_MAP[domainType] ?? '#374151',
            size: Math.max(1.5, EDGE_THICKNESS_MAP[domainType] ?? 2),
          };
        },
        nodeReducer: (_node, attrs) => {
          const ht = attrs.highThreat as boolean;
          if (!ht) return attrs;
          const pulse = Math.sin(pulsePhase) * 0.15 + 1.0;
          return {
            ...attrs,
            size: (attrs.size as number) * pulse,
            borderColor: attrs.color,
            borderSize: 2,
          };
        },
      });

      const pulseInterval = setInterval(() => {
        pulsePhase = (pulsePhase + 0.03) % (Math.PI * 2);
        sigma.refresh();
      }, 50);

      sigmaRef.current = sigma;
      if (onNodeSelect) {
        sigma.on('clickNode', ({ node }) => onNodeSelect(node));
      }
      dispose = () => {
        clearInterval(pulseInterval);
        sigma.kill();
        sigmaRef.current = null;
      };
    })();

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [containerRef, dto, onNodeSelect]);

  return sigmaRef;
}
