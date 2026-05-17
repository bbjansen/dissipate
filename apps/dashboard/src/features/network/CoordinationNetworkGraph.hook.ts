import { useEffect, useRef } from 'react'
import Sigma from 'sigma'
import { buildGraphologyGraph, type GraphDto } from './network.util'
import { EDGE_COLOR_MAP } from './network.constants'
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
    const sigma = new Sigma(graph, container, {
      renderEdgeLabels: false,
      defaultEdgeColor: '#374151',
      edgeReducer: (edge, attrs) => ({
        ...attrs,
        color: EDGE_COLOR_MAP[attrs.type as EdgeType] ?? '#374151',
      }),
    })
    sigmaRef.current = sigma
    if (onNodeSelect) {
      sigma.on('clickNode', ({ node }) => onNodeSelect(node))
    }
    return () => { sigma.kill() }
  }, [containerRef, dto, onNodeSelect])

  return sigmaRef
}
