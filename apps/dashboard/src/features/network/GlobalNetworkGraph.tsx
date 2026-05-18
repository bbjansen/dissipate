'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import MultiGraph from 'graphology'
import Sigma from 'sigma'
import forceAtlas2 from 'graphology-layout-forceatlas2'
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP } from './network.constants'
import type { EdgeType } from './network.constants'
import type { NetworkGraphResponse } from './hooks/useNetworkGraph'

interface Props {
  data: NetworkGraphResponse
}

interface TooltipState {
  visible: boolean
  x: number
  y: number
  label: string
  automationScore: number
  coordinationScore: number
  observationCount: number
  platform: string
}

const TOOLTIP_INITIAL: TooltipState = {
  visible: false,
  x: 0,
  y: 0,
  label: '',
  automationScore: 0,
  coordinationScore: 0,
  observationCount: 0,
  platform: '',
}

function nodeColor(automationScore: number): string {
  if (automationScore < 0.3) return '#22c55e'
  if (automationScore <= 0.6) return '#eab308'
  return '#ef4444'
}

function nodeSize(coordinationScore: number): number {
  return Math.max(4, Math.min(18, coordinationScore * 18 + 4))
}

function truncateId(id: string, maxLen = 16): string {
  if (id.length <= maxLen) return id
  return id.slice(0, maxLen - 1) + '\u2026'
}

function buildGraph(data: NetworkGraphResponse): MultiGraph {
  const graph = new MultiGraph({ multi: true })

  for (const node of data.nodes) {
    const aScore = node.automation_score ?? 0
    const cScore = node.coordination_score ?? 0
    const nodeKey = (node as any).platform_author_id ?? node.id
    if (graph.hasNode(nodeKey)) continue
    graph.addNode(nodeKey, {
      label: truncateId(nodeKey),
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: nodeSize(cScore),
      color: nodeColor(aScore),
      automation_score: aScore,
      coordination_score: cScore,
      observation_count: node.observation_count ?? 0,
      platform: node.platform ?? 'unknown',
    })
  }

  for (const edge of data.edges) {
    const source = (edge as any).source_platform_author_id ?? edge.source
    const target = (edge as any).target_platform_author_id ?? edge.target
    const edgeType = ((edge as any).edge_type ?? edge.type) as EdgeType
    if (!graph.hasNode(source) || !graph.hasNode(target)) continue
    const w = typeof edge.weight === 'string' ? parseFloat(edge.weight) : edge.weight
    const baseSize = EDGE_THICKNESS_MAP[edgeType] ?? 2
    graph.addEdge(source, target, {
      type: edgeType,
      weight: w,
      color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
      size: baseSize * Math.max(0.5, Math.min(2, w)),
    })
  }

  if (graph.order > 0) {
    forceAtlas2.assign(graph, {
      iterations: 200,
      settings: {
        gravity: 0.05,
        scalingRatio: 2,
        barnesHutOptimize: graph.order > 100,
      },
    })
  }

  return graph
}

export function GlobalNetworkGraph({ data }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const sigmaRef = useRef<Sigma | null>(null)
  const graphRef = useRef<MultiGraph | null>(null)
  const dragStateRef = useRef<{ node: string; isDragging: boolean } | null>(null)
  const router = useRouter()
  const [tooltip, setTooltip] = useState<TooltipState>(TOOLTIP_INITIAL)

  const handleNodeClick = useCallback(
    (nodeId: string) => {
      router.push(`/accounts/${nodeId}`)
    },
    [router],
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    if (data.nodes.length === 0) return

    const graph = buildGraph(data)
    graphRef.current = graph

    const renderer = new Sigma(graph, container, {
      renderEdgeLabels: false,
      defaultEdgeType: 'line',
      defaultEdgeColor: '#374151',
      labelColor: { color: '#d1d5db' },
      labelSize: 11,
      labelRenderedSizeThreshold: 8,
      allowInvalidContainer: true,
      edgeReducer: (_edge, attrs) => {
        const domainType = attrs.type as EdgeType
        const color = attrs.color ?? EDGE_COLOR_MAP[domainType] ?? '#374151'
        return {
          ...attrs,
          type: 'line',
          color,
          size: Math.max(1.5, attrs.size ?? EDGE_THICKNESS_MAP[domainType] ?? 2),
        }
      },
      nodeReducer: (_node, attrs) => attrs,
    })

    sigmaRef.current = renderer

    // --- Node drag support ---
    renderer.on('downNode', ({ node, event }) => {
      dragStateRef.current = { node, isDragging: true }
      graph.setNodeAttribute(node, 'highlighted', true)
      // Disable camera panning while dragging a node
      renderer.getCamera().disable()
      event.preventSigmaDefault()
    })

    const handleMouseMove = (e: MouseEvent) => {
      const drag = dragStateRef.current
      if (!drag?.isDragging) return
      const pos = renderer.viewportToGraph({ x: e.offsetX, y: e.offsetY })
      graph.setNodeAttribute(drag.node, 'x', pos.x)
      graph.setNodeAttribute(drag.node, 'y', pos.y)
    }

    const handleMouseUp = () => {
      const drag = dragStateRef.current
      if (!drag) return
      graph.removeNodeAttribute(drag.node, 'highlighted')
      dragStateRef.current = null
      renderer.getCamera().enable()
    }

    const sigmaContainer = renderer.getContainer()
    sigmaContainer.addEventListener('mousemove', handleMouseMove)
    sigmaContainer.addEventListener('mouseup', handleMouseUp)
    sigmaContainer.addEventListener('mouseleave', handleMouseUp)

    // --- Hover tooltip ---
    renderer.on('enterNode', ({ node }) => {
      const nodeAttrs = graph.getNodeAttributes(node)
      const nodeDisplay = renderer.getNodeDisplayData(node)
      if (!nodeDisplay) return

      const viewportPos = renderer.graphToViewport({ x: nodeDisplay.x, y: nodeDisplay.y })

      setTooltip({
        visible: true,
        x: viewportPos.x,
        y: viewportPos.y - nodeDisplay.size - 10,
        label: truncateId(node, 24),
        automationScore: nodeAttrs.automation_score ?? 0,
        coordinationScore: nodeAttrs.coordination_score ?? 0,
        observationCount: nodeAttrs.observation_count ?? 0,
        platform: nodeAttrs.platform ?? 'unknown',
      })
    })

    renderer.on('leaveNode', () => {
      setTooltip(TOOLTIP_INITIAL)
    })

    // --- Click to navigate (only if not dragging) ---
    renderer.on('clickNode', ({ node }) => {
      if (dragStateRef.current?.isDragging) return
      handleNodeClick(node)
    })

    return () => {
      sigmaContainer.removeEventListener('mousemove', handleMouseMove)
      sigmaContainer.removeEventListener('mouseup', handleMouseUp)
      sigmaContainer.removeEventListener('mouseleave', handleMouseUp)
      renderer.kill()
      sigmaRef.current = null
      graphRef.current = null
    }
  }, [data, handleNodeClick])

  if (data.nodes.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-gray-500">
        No network data available for the selected filters.
      </div>
    )
  }

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        style={{ backgroundColor: '#030712' }}
      />
      {tooltip.visible && (
        <div
          className="pointer-events-none absolute z-50 rounded border border-gray-700 bg-gray-800 px-3 py-2 text-xs shadow-lg"
          style={{
            left: tooltip.x,
            top: tooltip.y,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <p className="mb-1 font-semibold text-white">{tooltip.label}</p>
          <p className="text-gray-400">
            Platform: <span className="text-gray-200">{tooltip.platform}</span>
          </p>
          <p className="text-gray-400">
            Automation: <span className="text-gray-200">{tooltip.automationScore.toFixed(2)}</span>
          </p>
          <p className="text-gray-400">
            Coordination: <span className="text-gray-200">{tooltip.coordinationScore.toFixed(2)}</span>
          </p>
          <p className="text-gray-400">
            Observations: <span className="text-gray-200">{tooltip.observationCount}</span>
          </p>
        </div>
      )}
    </div>
  )
}
