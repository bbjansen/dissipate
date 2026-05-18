'use client'

import { useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from 'react'
import { useRouter } from 'next/navigation'
import MultiGraph from 'graphology'
import Sigma from 'sigma'
import forceAtlas2 from 'graphology-layout-forceatlas2'
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP, EDGE_LABEL_MAP } from './network.constants'
import type { EdgeType } from './network.constants'
import type { NetworkGraphResponse } from './hooks/useNetworkGraph'

export interface GlobalNetworkGraphHandle {
  getGraph: () => MultiGraph | null
}

interface Props {
  data: NetworkGraphResponse
  highlightedNodes?: Set<string> | null
  hiddenEdgeTypes?: Set<EdgeType>
  /** Set of node IDs on a highlighted path (bright cyan) */
  pathNodes?: Set<string> | null
  /** Set of edge keys on a highlighted path (thick cyan) */
  pathEdges?: Set<string> | null
  /** Called when a node is selected in the graph */
  onNodeSelect?: (nodeId: string) => void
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

interface EdgeTooltipState {
  visible: boolean
  x: number
  y: number
  edgeType: string
  weight: number
  sourceLabel: string
  targetLabel: string
  color: string
}

const EDGE_TOOLTIP_INITIAL: EdgeTooltipState = {
  visible: false,
  x: 0,
  y: 0,
  edgeType: '',
  weight: 0,
  sourceLabel: '',
  targetLabel: '',
  color: '',
}

function nodeColor(automationScore: number, coordinationScore: number): string {
  const threat = Math.max(automationScore, coordinationScore)
  if (threat >= 0.8) return '#ef4444'
  if (threat >= 0.6) return '#f97316'
  if (threat >= 0.4) return '#eab308'
  if (threat >= 0.2) return '#22c55e'
  return '#06b6d4'
}

function nodeSize(coordinationScore: number, observationCount: number, degree: number): number {
  const scoreComponent = coordinationScore * 12
  const obsComponent = Math.min(Math.log2(observationCount + 1) * 2, 8)
  const degreeComponent = Math.min(degree * 1.5, 10)
  return Math.max(5, Math.min(28, scoreComponent + obsComponent + degreeComponent + 3))
}

function isHighThreat(aScore: number, cScore: number): boolean {
  return Math.max(aScore, cScore) >= 0.6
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
    const obs = node.observation_count ?? 0
    const nodeKey = (node as any).platform_author_id ?? node.id
    if (graph.hasNode(nodeKey)) continue
    graph.addNode(nodeKey, {
      label: truncateId(nodeKey),
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: 5, // placeholder — recalculated after edges
      color: nodeColor(aScore, cScore),
      automation_score: aScore,
      coordination_score: cScore,
      observation_count: obs,
      platform: node.platform ?? 'unknown',
      highThreat: isHighThreat(aScore, cScore),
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
      size: baseSize * Math.max(0.5, Math.min(2.5, w)),
    })
  }

  // Recalculate node sizes now that degree is known
  graph.forEachNode((node) => {
    const attrs = graph.getNodeAttributes(node)
    const degree = graph.degree(node)
    graph.setNodeAttribute(node, 'size', nodeSize(
      attrs.coordination_score ?? 0,
      attrs.observation_count ?? 0,
      degree,
    ))
  })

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
    })
  }

  return graph
}

const PLATFORM_COLORS: Record<string, string> = {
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
}

function platformBadgeColor(platform: string): string {
  const key = platform.toLowerCase()
  return PLATFORM_COLORS[key] ?? '#6b7280'
}

function scoreThreatLevel(score: number): {
  label: string
  color: string
} {
  if (score < 0.3) return { label: 'Low', color: 'text-emerald-400' }
  if (score <= 0.6) return { label: 'Medium', color: 'text-amber-400' }
  return { label: 'High', color: 'text-red-400' }
}

function ScoreBar({
  label,
  value,
  barColor,
}: {
  label: string
  value: number
  barColor: string
}) {
  const pct = Math.round(value * 100)
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 text-[10px] text-gray-500">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-700/60">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>
      <span className="w-8 text-right text-[11px] tabular-nums text-gray-300">
        {value.toFixed(2)}
      </span>
    </div>
  )
}

export const GlobalNetworkGraph = forwardRef<GlobalNetworkGraphHandle, Props>(
function GlobalNetworkGraphInner({ data, highlightedNodes, hiddenEdgeTypes, pathNodes, pathEdges, onNodeSelect }, ref) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const sigmaRef = useRef<Sigma | null>(null)
  const graphRef = useRef<MultiGraph | null>(null)
  const dragStateRef = useRef<{ node: string; isDragging: boolean } | null>(null)
  const highlightedNodesRef = useRef<Set<string> | null>(null)
  const hiddenEdgeTypesRef = useRef<Set<EdgeType>>(new Set())
  const pathNodesRef = useRef<Set<string> | null>(null)
  const pathEdgesRef = useRef<Set<string> | null>(null)
  const router = useRouter()
  const [tooltip, setTooltip] = useState<TooltipState>(TOOLTIP_INITIAL)
  const [edgeTooltip, setEdgeTooltip] = useState<EdgeTooltipState>(EDGE_TOOLTIP_INITIAL)

  useImperativeHandle(ref, () => ({
    getGraph: () => graphRef.current,
  }), [])

  // Keep refs in sync for use inside Sigma reducers
  useEffect(() => {
    highlightedNodesRef.current = highlightedNodes ?? null
    sigmaRef.current?.refresh()
  }, [highlightedNodes])

  useEffect(() => {
    hiddenEdgeTypesRef.current = hiddenEdgeTypes ?? new Set()
    sigmaRef.current?.refresh()
  }, [hiddenEdgeTypes])

  useEffect(() => {
    pathNodesRef.current = pathNodes ?? null
    pathEdgesRef.current = pathEdges ?? null
    sigmaRef.current?.refresh()
  }, [pathNodes, pathEdges])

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

    // Animated halo pulse for high-threat nodes
    let pulsePhase = 0
    const pulseInterval = setInterval(() => {
      pulsePhase = (pulsePhase + 0.03) % (Math.PI * 2)
      renderer.refresh()
    }, 50)

    const renderer = new Sigma(graph, container, {
      renderEdgeLabels: false,
      defaultEdgeType: 'line',
      defaultEdgeColor: '#1f2937',
      labelColor: { color: '#d1d5db' },
      labelFont: 'JetBrains Mono, Menlo, monospace',
      labelSize: 10,
      labelRenderedSizeThreshold: 10,
      allowInvalidContainer: true,
      zIndex: true,
      enableEdgeEvents: true,
      edgeReducer: (edge, attrs) => {
        const domainType = attrs.type as EdgeType
        const color = attrs.color ?? EDGE_COLOR_MAP[domainType] ?? '#374151'
        const size = Math.max(1, attrs.size ?? EDGE_THICKNESS_MAP[domainType] ?? 2)

        // Edge type filter: hide edges whose type is toggled off
        if (hiddenEdgeTypesRef.current.has(domainType)) {
          return { ...attrs, type: 'line', color: 'transparent', size: 0, hidden: true }
        }

        // Path highlight: bright cyan for path edges, dim everything else
        const pe = pathEdgesRef.current
        if (pe) {
          if (pe.has(edge)) {
            return { ...attrs, type: 'line', color: '#22d3ee', size: Math.max(4, size * 1.8), zIndex: 2 }
          }
          return { ...attrs, type: 'line', color: color + '15', size: size * 0.4 }
        }

        // Cluster highlight: dim edges not within the selected cluster
        const hl = highlightedNodesRef.current
        if (hl) {
          const src = graph.source(edge)
          const tgt = graph.target(edge)
          if (!hl.has(src) || !hl.has(tgt)) {
            return { ...attrs, type: 'line', color: color + '1A', size: size * 0.5 }
          }
        }

        return { ...attrs, type: 'line', color, size }
      },
      nodeReducer: (node, attrs) => {
        const ht = attrs.highThreat as boolean
        const isDragged = attrs.highlighted as boolean

        // Path highlight: bright cyan for path nodes, dim everything else
        const pn = pathNodesRef.current
        if (pn) {
          if (pn.has(node)) {
            return {
              ...attrs,
              color: '#22d3ee',
              size: Math.max(10, (attrs.size as number) * 1.3),
              borderColor: '#06b6d4',
              borderSize: 3,
              zIndex: 3,
            }
          }
          return {
            ...attrs,
            color: (attrs.color as string) + '15',
            label: '',
            zIndex: 0,
          }
        }

        // Cluster highlight: dim nodes not in the selected cluster
        const hl = highlightedNodesRef.current
        const dimmed = hl ? !hl.has(node) : false

        if (dimmed) {
          return {
            ...attrs,
            color: (attrs.color as string) + '1A',
            label: '',
            zIndex: 0,
          }
        }

        // Dragged node: boost size and add highlight border
        if (isDragged) {
          return {
            ...attrs,
            size: (attrs.size as number) * 1.15,
            zIndex: 2,
            borderColor: '#22d3ee',
            borderSize: 3,
            color: attrs.color,
          }
        }

        if (!ht) return { ...attrs, zIndex: 0 }

        // Pulsing halo: modulate size for high-threat nodes
        const pulse = Math.sin(pulsePhase) * 0.15 + 1.0
        return {
          ...attrs,
          size: (attrs.size as number) * pulse,
          zIndex: 1,
          borderColor: attrs.color,
          borderSize: 2,
        }
      },
    })

    sigmaRef.current = renderer

    // --- Node drag support ---
    renderer.on('downNode', ({ node, event }) => {
      dragStateRef.current = { node, isDragging: true }
      graph.setNodeAttribute(node, 'highlighted', true)
      // Disable camera panning while dragging a node
      renderer.getCamera().disable()
      renderer.getContainer().style.cursor = 'grabbing'
      event.preventSigmaDefault()
    })

    // Grab cursor on node hover (when not dragging)
    renderer.on('enterNode', () => {
      if (!dragStateRef.current?.isDragging) {
        renderer.getContainer().style.cursor = 'grab'
      }
    })

    renderer.on('leaveNode', () => {
      if (!dragStateRef.current?.isDragging) {
        renderer.getContainer().style.cursor = 'default'
      }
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
      renderer.getContainer().style.cursor = 'default'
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

    // --- Edge hover tooltip ---
    renderer.on('enterEdge', ({ edge, event }) => {
      const edgeAttrs = graph.getEdgeAttributes(edge)
      const source = graph.source(edge)
      const target = graph.target(edge)
      const edgeType = edgeAttrs.type as EdgeType

      const mouseEvent = event.original as MouseEvent
      const containerRect = renderer.getContainer().getBoundingClientRect()

      setEdgeTooltip({
        visible: true,
        x: mouseEvent.clientX - containerRect.left,
        y: mouseEvent.clientY - containerRect.top - 12,
        edgeType: EDGE_LABEL_MAP[edgeType] ?? edgeType,
        weight: edgeAttrs.weight ?? 0,
        sourceLabel: truncateId(source, 20),
        targetLabel: truncateId(target, 20),
        color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
      })
    })

    renderer.on('leaveEdge', () => {
      setEdgeTooltip(EDGE_TOOLTIP_INITIAL)
    })

    // --- Click to navigate or select (only if not dragging) ---
    renderer.on('clickNode', ({ node }) => {
      if (dragStateRef.current?.isDragging) return
      if (onNodeSelect) {
        onNodeSelect(node)
      } else {
        handleNodeClick(node)
      }
    })

    return () => {
      clearInterval(pulseInterval)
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
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <svg
          width="56"
          height="56"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-gray-600"
        >
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <circle cx="12" cy="18" r="2.5" />
          <line x1="8.2" y1="7" x2="10.5" y2="16" />
          <line x1="15.8" y1="7" x2="13.5" y2="16" />
          <line x1="8.5" y1="6" x2="15.5" y2="6" />
        </svg>
        <div className="text-center">
          <p className="text-sm font-medium text-gray-400">
            No network activity detected
          </p>
          <p className="mt-1 text-xs text-gray-600">
            Adjust filters or expand the time window to surface connections
          </p>
        </div>
      </div>
    )
  }

  const automationThreat = scoreThreatLevel(tooltip.automationScore)
  const coordinationThreat = scoreThreatLevel(tooltip.coordinationScore)

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        style={{ backgroundColor: '#030712' }}
      />

      {/* Zoom controls hint */}
      <div className="pointer-events-none absolute bottom-4 left-4">
        <div className="flex items-center gap-3 rounded-lg border border-gray-700/20 bg-gray-900/50 px-3 py-1.5 backdrop-blur-sm">
          <span className="flex items-center gap-1 text-[10px] text-gray-500">
            <kbd className="rounded border border-gray-700/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-gray-400">
              +
            </kbd>
            <kbd className="rounded border border-gray-700/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-gray-400">
              -
            </kbd>
            zoom
          </span>
          <span className="text-[10px] text-gray-600">|</span>
          <span className="text-[10px] text-gray-500">drag to pan</span>
          <span className="text-[10px] text-gray-600">|</span>
          <span className="text-[10px] text-gray-500">drag node to reposition</span>
          <span className="text-[10px] text-gray-600">|</span>
          <span className="text-[10px] text-gray-500">
            click node to inspect
          </span>
        </div>
      </div>

      {/* Tooltip */}
      {tooltip.visible && (
        <div
          className="pointer-events-none absolute z-50"
          style={{
            left: tooltip.x,
            top: tooltip.y,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <div className="w-56 rounded-lg border border-gray-700/40 bg-gray-900/95 p-3 shadow-2xl shadow-black/40 backdrop-blur-md">
            {/* Header with platform badge */}
            <div className="mb-2.5 flex items-center gap-2">
              <span
                className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white"
                style={{ backgroundColor: platformBadgeColor(tooltip.platform) }}
              >
                {tooltip.platform}
              </span>
              <span className="truncate text-xs font-medium text-gray-200">
                {tooltip.label}
              </span>
            </div>

            {/* Score bars */}
            <div className="mb-2 space-y-1.5">
              <ScoreBar
                label="Automation"
                value={tooltip.automationScore}
                barColor={
                  tooltip.automationScore > 0.6
                    ? '#ef4444'
                    : tooltip.automationScore > 0.3
                      ? '#eab308'
                      : '#22c55e'
                }
              />
              <ScoreBar
                label="Coordination"
                value={tooltip.coordinationScore}
                barColor={
                  tooltip.coordinationScore > 0.6
                    ? '#ef4444'
                    : tooltip.coordinationScore > 0.3
                      ? '#eab308'
                      : '#22c55e'
                }
              />
            </div>

            {/* Metadata row */}
            <div className="flex items-center justify-between border-t border-gray-700/30 pt-2">
              <div className="flex items-center gap-3">
                <div className="flex flex-col">
                  <span className="text-[10px] text-gray-500">Observations</span>
                  <span className="text-xs font-semibold tabular-nums text-white">
                    {tooltip.observationCount.toLocaleString()}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-gray-500">Threat</span>
                  <span
                    className={`text-xs font-semibold ${
                      tooltip.automationScore > tooltip.coordinationScore
                        ? automationThreat.color
                        : coordinationThreat.color
                    }`}
                  >
                    {tooltip.automationScore > tooltip.coordinationScore
                      ? automationThreat.label
                      : coordinationThreat.label}
                  </span>
                </div>
              </div>
            </div>

            {/* Click hint */}
            <div className="mt-2 border-t border-gray-700/20 pt-1.5 text-center text-[10px] text-gray-600">
              Click to view account
            </div>
          </div>
        </div>
      )}

      {/* Edge tooltip */}
      {edgeTooltip.visible && (
        <div
          className="pointer-events-none absolute z-50"
          style={{
            left: edgeTooltip.x,
            top: edgeTooltip.y,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <div className="w-52 rounded-lg border border-gray-700/40 bg-gray-900/95 p-3 shadow-2xl shadow-black/40 backdrop-blur-md">
            {/* Edge type badge */}
            <div className="mb-2 flex items-center gap-2">
              <span
                className="inline-flex h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: edgeTooltip.color }}
              />
              <span className="text-xs font-medium text-gray-200">
                {edgeTooltip.edgeType}
              </span>
            </div>

            {/* Source -> Target */}
            <div className="mb-2 flex items-center gap-1.5 text-[11px]">
              <span className="truncate font-mono text-cyan-400">{edgeTooltip.sourceLabel}</span>
              <svg width="12" height="8" viewBox="0 0 12 8" className="shrink-0 text-gray-500">
                <path d="M0 4h9M7 1l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="truncate font-mono text-cyan-400">{edgeTooltip.targetLabel}</span>
            </div>

            {/* Weight */}
            <div className="flex items-center justify-between border-t border-gray-700/30 pt-2">
              <span className="text-[10px] text-gray-500">Weight</span>
              <span className="text-xs font-semibold tabular-nums text-amber-400">
                {edgeTooltip.weight.toFixed(3)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
})

GlobalNetworkGraph.displayName = 'GlobalNetworkGraph'
