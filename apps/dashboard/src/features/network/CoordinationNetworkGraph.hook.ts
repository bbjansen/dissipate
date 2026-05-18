import { useEffect, useRef } from 'react'
import Sigma from 'sigma'
import forceAtlas2 from 'graphology-layout-forceatlas2'
import { buildGraphologyGraph, type GraphDto } from './network.util'
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP } from './network.constants'
import type { EdgeType } from './network.constants'

interface Options {
  containerRef: React.RefObject<HTMLDivElement | null>
  dto: GraphDto
  onNodeSelect?: (nodeId: string) => void
}

export function useCoordinationGraph({ containerRef, dto, onNodeSelect }: Options) {
  const sigmaRef = useRef<Sigma | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const graph = buildGraphologyGraph(dto)

    if (graph.order === 0) return

    // Assign random initial positions then run layout
    graph.forEachNode((node) => {
      graph.setNodeAttribute(node, 'x', Math.random() * 100)
      graph.setNodeAttribute(node, 'y', Math.random() * 100)
    })
    forceAtlas2.assign(graph, {
      iterations: 150,
      settings: { gravity: 0.1, scalingRatio: 2 },
    })

    const sigma = new Sigma(graph, container, {
      renderEdgeLabels: false,
      defaultEdgeType: 'line',
      defaultEdgeColor: '#374151',
      labelColor: { color: '#d1d5db' },
      labelSize: 10,
      edgeReducer: (_edge, attrs) => {
        const domainType = attrs.type as EdgeType
        return {
          ...attrs,
          type: 'line',
          color: EDGE_COLOR_MAP[domainType] ?? '#374151',
          size: Math.max(1.5, EDGE_THICKNESS_MAP[domainType] ?? 2),
        }
      },
      nodeReducer: (_node, attrs) => attrs,
    })
    sigmaRef.current = sigma
    if (onNodeSelect) {
      sigma.on('clickNode', ({ node }) => onNodeSelect(node))
    }
    return () => { sigma.kill() }
  }, [containerRef, dto, onNodeSelect])

  return sigmaRef
}
