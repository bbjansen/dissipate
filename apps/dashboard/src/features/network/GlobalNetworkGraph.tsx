'use client'

import { useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from 'react'
import { useRouter } from 'next/navigation'
import MultiGraph from 'graphology'
import Sigma from 'sigma'
import forceAtlas2 from 'graphology-layout-forceatlas2'
import { EDGE_COLOR_MAP, EDGE_THICKNESS_MAP, EDGE_LABEL_MAP } from './network.constants'
import type { EdgeType } from './network.constants'
import type { NetworkGraphResponse } from './hooks/useNetworkGraph'
import { NodeContextMenu, CONTEXT_MENU_INITIAL } from './NodeContextMenu'
import type { ContextMenuState, ContextMenuAction } from './NodeContextMenu'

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
  /** Whether to animate flow dashes on high-weight edges */
  animateFlows?: boolean
  /** Replay cutoff timestamp — edges after this are hidden via reducer (no rebuild) */
  replayCutoff?: Date | null
  /** Called when the graphology instance is ready */
  onGraphReady?: (graph: MultiGraph) => void
  /** Context menu action callbacks for right-click on nodes */
  contextMenuActions?: ContextMenuAction
  /** Set of node IDs hidden via "Hide Node" in context menu */
  hiddenNodes?: Set<string> | null
  /** Set of multi-selected node IDs (displayed with cyan border ring) */
  selectedNodes?: Set<string> | null
  /** Callback when shift-clicking a node to toggle its selection */
  onToggleNodeSelection?: (nodeId: string) => void
  /** Callback for box selection — receives array of node IDs within the rectangle */
  onBoxSelect?: (nodeIds: string[]) => void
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
  if (threat >= 0.85) return '#dc2626'
  if (threat >= 0.7) return '#ef4444'
  if (threat >= 0.5) return '#f97316'
  if (threat >= 0.3) return '#eab308'
  return '#22c55e'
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
    const ws = (edge as any).window_start
    graph.addEdge(source, target, {
      type: 'line',
      edgeType,
      weight: w,
      color: EDGE_COLOR_MAP[edgeType] ?? '#374151',
      size: baseSize * Math.max(0.5, Math.min(2.5, w)),
      _windowStart: ws ? new Date(ws).getTime() : 0,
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
      <span className="w-20 text-[10px] text-content-muted">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-700/60">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>
      <span className="w-8 text-right text-[11px] tabular-nums text-content">
        {value.toFixed(2)}
      </span>
    </div>
  )
}

export const GlobalNetworkGraph = forwardRef<GlobalNetworkGraphHandle, Props>(
function GlobalNetworkGraphInner({ data, highlightedNodes, hiddenEdgeTypes, pathNodes, pathEdges, onNodeSelect, animateFlows, replayCutoff, onGraphReady, contextMenuActions, hiddenNodes, selectedNodes, onToggleNodeSelection, onBoxSelect }, ref) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const sigmaRef = useRef<Sigma | null>(null)
  const graphRef = useRef<MultiGraph | null>(null)
  const dragStateRef = useRef<{ node: string; isDragging: boolean } | null>(null)
  const highlightedNodesRef = useRef<Set<string> | null>(null)
  const hiddenEdgeTypesRef = useRef<Set<EdgeType>>(new Set())
  const pathNodesRef = useRef<Set<string> | null>(null)
  const pathEdgesRef = useRef<Set<string> | null>(null)
  const animateFlowsRef = useRef<boolean>(false)
  const replayCutoffRef = useRef<number | null>(null)
  const hiddenNodesRef = useRef<Set<string> | null>(null)
  const selectedNodesRef = useRef<Set<string> | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(CONTEXT_MENU_INITIAL)
  // Box selection state
  const boxSelectRef = useRef<{ startX: number; startY: number; active: boolean } | null>(null)
  const [boxRect, setBoxRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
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

  useEffect(() => {
    animateFlowsRef.current = animateFlows ?? false
  }, [animateFlows])

  useEffect(() => {
    replayCutoffRef.current = replayCutoff ? replayCutoff.getTime() : null
    sigmaRef.current?.refresh()
  }, [replayCutoff])

  useEffect(() => {
    hiddenNodesRef.current = hiddenNodes ?? null
    sigmaRef.current?.refresh()
  }, [hiddenNodes])

  useEffect(() => {
    selectedNodesRef.current = selectedNodes ?? null
    sigmaRef.current?.refresh()
  }, [selectedNodes])

  const handleCloseContextMenu = useCallback(() => {
    setContextMenu(CONTEXT_MENU_INITIAL)
  }, [])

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
    onGraphReady?.(graph)

    // ----- Entrance animation state -----
    // Store final sizes/colors and compute staggered entrance delays
    const nodeTargets = new Map<string, { size: number; color: string }>()
    const nodeDelays = new Map<string, number>()
    const maxDelay = 1500 // 1.5s total entrance duration
    let maxDegree = 1
    graph.forEachNode((node) => {
      const deg = graph.degree(node)
      if (deg > maxDegree) maxDegree = deg
    })
    graph.forEachNode((node) => {
      const attrs = graph.getNodeAttributes(node)
      const deg = graph.degree(node)
      nodeTargets.set(node, { size: attrs.size as number, color: attrs.color as string })
      // High-degree nodes appear first (lower delay)
      const normalizedDeg = deg / maxDegree
      const delay = (1 - normalizedDeg) * maxDelay
      nodeDelays.set(node, delay)
      // Start invisible
      graph.setNodeAttribute(node, 'size', 0)
      graph.setNodeAttribute(node, 'color', 'transparent')
      graph.setNodeAttribute(node, '_entranceProgress', 0)
    })

    // Track whether entrance animation is complete
    let entranceComplete = false
    const entranceStart = performance.now()

    // ----- Animation phases -----
    let pulsePhase = 0
    let flowOffset = 0

    // Single animation loop drives all effects
    let animFrameId: number
    function animationLoop(now: number) {
      let needsRefresh = false

      // -- Entrance animation --
      if (!entranceComplete) {
        const elapsed = now - entranceStart
        let allDone = true
        graph.forEachNode((node) => {
          const target = nodeTargets.get(node)
          const delay = nodeDelays.get(node) ?? 0
          if (!target) return

          const localElapsed = elapsed - delay
          if (localElapsed <= 0) {
            allDone = false
            return
          }

          const duration = 400 // each node's fade-in duration
          const t = Math.min(1, localElapsed / duration)
          // Ease-out cubic
          const eased = 1 - Math.pow(1 - t, 3)

          // Pulse: briefly overshoot to 120% then settle
          const overshoot = t < 1 ? 1 + 0.2 * Math.sin(t * Math.PI) : 1
          const currentSize = target.size * eased * overshoot

          graph.setNodeAttribute(node, 'size', currentSize)
          graph.setNodeAttribute(node, '_entranceProgress', eased)

          // Fade color from transparent
          if (eased > 0) {
            graph.setNodeAttribute(node, 'color', target.color)
          }

          if (t < 1) allDone = false
        })

        if (allDone && elapsed > maxDelay + 400) {
          entranceComplete = true
          // Ensure final sizes are exact
          graph.forEachNode((node) => {
            const target = nodeTargets.get(node)
            if (target) {
              graph.setNodeAttribute(node, 'size', target.size)
              graph.setNodeAttribute(node, 'color', target.color)
              graph.setNodeAttribute(node, '_entranceProgress', 1)
            }
          })
        }
        needsRefresh = true
      }

      // -- Pulse phase for glow/halo effects (always runs) --
      pulsePhase = (pulsePhase + 0.03) % (Math.PI * 2)
      needsRefresh = true

      // -- Flow offset for edge dashes --
      if (animateFlowsRef.current) {
        flowOffset = (flowOffset + 0.3) % 100
      }

      if (needsRefresh) {
        renderer.refresh()
      }

      animFrameId = requestAnimationFrame(animationLoop)
    }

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
        const domainType = (attrs.edgeType ?? attrs.type) as EdgeType
        const color = attrs.color ?? EDGE_COLOR_MAP[domainType] ?? '#374151'
        const size = Math.max(1, attrs.size ?? EDGE_THICKNESS_MAP[domainType] ?? 2)

        // Hide edges connected to hidden nodes
        const hn = hiddenNodesRef.current
        if (hn && hn.size > 0) {
          const src = graph.source(edge)
          const tgt = graph.target(edge)
          if (hn.has(src) || hn.has(tgt)) {
            return { ...attrs, hidden: true, color: 'transparent', size: 0 }
          }
        }

        // Replay cutoff: hide edges after the time cursor
        const cutoff = replayCutoffRef.current
        if (cutoff !== null) {
          const ws = (attrs._windowStart as number) ?? 0
          if (ws > cutoff) {
            return { ...attrs, hidden: true, color: 'transparent', size: 0 }
          }
        }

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

        // Edge flow animation: soft glow pulse with brightness cycling
        if (animateFlowsRef.current) {
          const w = (attrs.weight as number) ?? 0
          const phase = flowOffset * 0.08 + w * 8
          const pulse = 0.5 + 0.5 * Math.sin(phase)

          const r = parseInt(color.slice(1, 3), 16)
          const g = parseInt(color.slice(3, 5), 16)
          const b = parseInt(color.slice(5, 7), 16)
          // Subtle brightening toward white at pulse peak
          const brighten = pulse * 0.3
          const lr = Math.min(255, Math.round(r + (255 - r) * brighten))
          const lg = Math.min(255, Math.round(g + (255 - g) * brighten))
          const lb = Math.min(255, Math.round(b + (255 - b) * brighten))
          const alpha = 0.5 + 0.5 * pulse

          // Gentle size pulse proportional to weight
          const sizeMult = 1.0 + pulse * 0.4 * Math.min(w, 1)

          return { ...attrs, type: 'line', color: `rgba(${lr},${lg},${lb},${alpha})`, size: size * sizeMult }
        }

        return { ...attrs, type: 'line', color, size }
      },
      nodeReducer: (node, attrs) => {
        const ht = attrs.highThreat as boolean
        const isDragged = attrs.highlighted as boolean
        const entranceProgress = (attrs._entranceProgress as number) ?? 1

        // Replay cutoff: hide nodes whose edges are all hidden
        const cutoff = replayCutoffRef.current
        if (cutoff !== null) {
          let hasVisibleEdge = false
          graph.forEachEdge(node, (_e, ea) => {
            if (hasVisibleEdge) return
            const ws = (ea._windowStart as number) ?? 0
            if (ws <= cutoff) hasVisibleEdge = true
          })
          if (!hasVisibleEdge) {
            return { ...attrs, hidden: true, label: '' }
          }
        }

        // Hide nodes that were hidden via context menu
        const hn = hiddenNodesRef.current
        if (hn && hn.has(node)) {
          return { ...attrs, hidden: true, label: '' }
        }

        // During entrance, hide label until node is mostly visible
        const showLabel = entranceProgress > 0.7

        // Multi-selection: cyan border ring on selected nodes, dim others when selection active
        const sn = selectedNodesRef.current
        const isSelected = sn && sn.size > 0 && sn.has(node)
        const hasSelection = sn && sn.size > 0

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

        // Suppress label during entrance
        if (!showLabel) {
          return { ...attrs, label: '', zIndex: 0 }
        }

        // Multi-selection visual: selected nodes get cyan border, unselected dim
        if (hasSelection && !isDragged) {
          if (isSelected) {
            return {
              ...attrs,
              borderColor: '#22d3ee',
              borderSize: 3,
              zIndex: 2,
            }
          }
          // Dim unselected nodes when any selection is active
          return {
            ...attrs,
            color: (attrs.color as string) + '40',
            label: '',
            zIndex: 0,
          }
        }

        // When flows are animated, nodes get a soft glow halo
        if (animateFlowsRef.current) {
          const baseSize = attrs.size as number
          const baseColor = attrs.color as string
          const degree = graph.degree(node)
          const nodePulse = 0.5 + 0.5 * Math.sin(pulsePhase * 0.8 + degree * 0.2)
          return {
            ...attrs,
            size: baseSize,
            borderColor: baseColor + Math.round(nodePulse * 30 + 10).toString(16).padStart(2, '0'),
            borderSize: baseSize * 0.4 * nodePulse,
            zIndex: ht ? 1 : 0,
          }
        }

        if (!ht) return { ...attrs, zIndex: 0 }

        // Glow + pulsing halo for high-threat nodes (coordination_score > 0.7)
        const coordScore = (attrs.coordination_score as number) ?? 0
        const baseSize = attrs.size as number
        const baseColor = attrs.color as string

        if (coordScore > 0.7) {
          // Pulse glow between 1.5x and 2.0x
          const glowPulse = 1.5 + 0.5 * (0.5 + 0.5 * Math.sin(pulsePhase))
          const glowSize = baseSize * glowPulse

          return {
            ...attrs,
            size: baseSize,
            zIndex: 1,
            // Use border as the glow ring
            borderColor: baseColor + '33', // 20% opacity
            borderSize: glowSize - baseSize,
          }
        }

        // Standard pulse for high-threat (non-glow) nodes
        const pulse = Math.sin(pulsePhase) * 0.15 + 1.0
        return {
          ...attrs,
          size: baseSize * pulse,
          zIndex: 1,
          borderColor: baseColor,
          borderSize: 2,
        }
      },
    })

    // Start the unified animation loop
    animFrameId = requestAnimationFrame(animationLoop)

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
    renderer.on('clickNode', ({ node, event }) => {
      if (dragStateRef.current?.isDragging) return
      const mouseEvent = event.original as MouseEvent
      // Shift+click toggles multi-selection
      if (mouseEvent.shiftKey && onToggleNodeSelection) {
        onToggleNodeSelection(node)
        return
      }
      if (onNodeSelect) {
        onNodeSelect(node)
      } else {
        handleNodeClick(node)
      }
    })

    // --- Right-click context menu ---
    renderer.on('rightClickNode', ({ node, event }) => {
      const mouseEvent = event.original as MouseEvent
      mouseEvent.preventDefault()
      const containerRect = sigmaContainer.getBoundingClientRect()
      const nodeAttrs = graph.getNodeAttributes(node)
      setContextMenu({
        visible: true,
        x: mouseEvent.clientX - containerRect.left,
        y: mouseEvent.clientY - containerRect.top,
        nodeId: node,
        nodeLabel: (nodeAttrs.label as string) ?? node,
      })
    })

    // Prevent default browser context menu on the sigma container
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault()
    }
    sigmaContainer.addEventListener('contextmenu', handleContextMenu)

    // --- Box selection (Shift+drag on empty space) ---
    const handleBoxMouseDown = (e: MouseEvent) => {
      if (!e.shiftKey || e.button !== 0) return
      // Only start box selection if not clicking on a node
      // Check if any node is near the click position by iterating display data
      let clickedNode = false
      const clickX = e.offsetX
      const clickY = e.offsetY
      graph.forEachNode((node) => {
        if (clickedNode) return
        const display = renderer.getNodeDisplayData(node)
        if (!display || display.hidden) return
        const vp = renderer.graphToViewport({ x: display.x, y: display.y })
        const dist = Math.sqrt((vp.x - clickX) ** 2 + (vp.y - clickY) ** 2)
        if (dist <= display.size + 4) clickedNode = true
      })
      if (clickedNode) return
      boxSelectRef.current = { startX: e.offsetX, startY: e.offsetY, active: true }
      e.preventDefault()
    }

    const handleBoxMouseMove = (e: MouseEvent) => {
      const bs = boxSelectRef.current
      if (!bs?.active) return
      const x = Math.min(bs.startX, e.offsetX)
      const y = Math.min(bs.startY, e.offsetY)
      const w = Math.abs(e.offsetX - bs.startX)
      const h = Math.abs(e.offsetY - bs.startY)
      setBoxRect({ x, y, w, h })
    }

    const handleBoxMouseUp = (e: MouseEvent) => {
      const bs = boxSelectRef.current
      if (!bs?.active) return
      boxSelectRef.current = null

      const x1 = Math.min(bs.startX, e.offsetX)
      const y1 = Math.min(bs.startY, e.offsetY)
      const x2 = Math.max(bs.startX, e.offsetX)
      const y2 = Math.max(bs.startY, e.offsetY)

      // Only count as a box selection if the rectangle is large enough
      if (x2 - x1 > 5 && y2 - y1 > 5 && onBoxSelect) {
        const selectedIds: string[] = []
        graph.forEachNode((node) => {
          const display = renderer.getNodeDisplayData(node)
          if (!display || display.hidden) return
          const vp = renderer.graphToViewport({ x: display.x, y: display.y })
          if (vp.x >= x1 && vp.x <= x2 && vp.y >= y1 && vp.y <= y2) {
            selectedIds.push(node)
          }
        })
        if (selectedIds.length > 0) {
          onBoxSelect(selectedIds)
        }
      }
      setBoxRect(null)
    }

    sigmaContainer.addEventListener('mousedown', handleBoxMouseDown)
    sigmaContainer.addEventListener('mousemove', handleBoxMouseMove)
    sigmaContainer.addEventListener('mouseup', handleBoxMouseUp)

    return () => {
      cancelAnimationFrame(animFrameId)
      sigmaContainer.removeEventListener('mousemove', handleMouseMove)
      sigmaContainer.removeEventListener('mouseup', handleMouseUp)
      sigmaContainer.removeEventListener('mouseleave', handleMouseUp)
      sigmaContainer.removeEventListener('contextmenu', handleContextMenu)
      sigmaContainer.removeEventListener('mousedown', handleBoxMouseDown)
      sigmaContainer.removeEventListener('mousemove', handleBoxMouseMove)
      sigmaContainer.removeEventListener('mouseup', handleBoxMouseUp)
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
          className="text-content-muted"
        >
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <circle cx="12" cy="18" r="2.5" />
          <line x1="8.2" y1="7" x2="10.5" y2="16" />
          <line x1="15.8" y1="7" x2="13.5" y2="16" />
          <line x1="8.5" y1="6" x2="15.5" y2="6" />
        </svg>
        <div className="text-center">
          <p className="text-xs font-medium text-content-secondary">
            No network activity detected
          </p>
          <p className="mt-1 text-xs text-content-muted">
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
      {/* CSS glow overlay when flows are active — gives depth/bloom effect */}
      {animateFlows && (
        <div
          className="pointer-events-none absolute inset-0 mix-blend-screen opacity-20"
          style={{
            background: 'radial-gradient(ellipse at center, rgba(6,182,212,0.15) 0%, transparent 70%)',
            filter: 'blur(40px)',
          }}
        />
      )}

      {/* Zoom controls hint */}
      <div className="pointer-events-none absolute bottom-4 left-4">
        <div className="flex items-center gap-3 rounded-lg border border-border/20 bg-surface-card px-3 py-1.5 backdrop-blur-sm">
          <span className="flex items-center gap-1 text-[10px] text-content-muted">
            <kbd className="rounded border border-border/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-content-secondary">
              +
            </kbd>
            <kbd className="rounded border border-border/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-content-secondary">
              -
            </kbd>
            zoom
          </span>
          <span className="text-[10px] text-content-muted">|</span>
          <span className="text-[10px] text-content-muted">drag to pan</span>
          <span className="text-[10px] text-content-muted">|</span>
          <span className="text-[10px] text-content-muted">drag node to reposition</span>
          <span className="text-[10px] text-content-muted">|</span>
          <span className="text-[10px] text-content-muted">
            click node to inspect
          </span>
          <span className="text-[10px] text-content-muted">|</span>
          <span className="text-[10px] text-content-muted">right-click for menu</span>
          <span className="text-[10px] text-content-muted">|</span>
          <span className="flex items-center gap-1 text-[10px] text-content-muted">
            <kbd className="rounded border border-border/40 bg-gray-800/60 px-1 py-0.5 font-mono text-[9px] text-content-secondary">
              Shift
            </kbd>
            +click to select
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
          <div className="w-56 rounded-lg border border-border/40 bg-gray-800 p-3 shadow-2xl shadow-black/40">
            {/* Header with platform badge */}
            <div className="mb-2.5 flex items-center gap-2">
              <span
                className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-content"
                style={{ backgroundColor: platformBadgeColor(tooltip.platform) }}
              >
                {tooltip.platform}
              </span>
              <span className="truncate text-xs font-medium text-content">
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
            <div className="flex items-center justify-between border-t border-border/30 pt-2">
              <div className="flex items-center gap-3">
                <div className="flex flex-col">
                  <span className="text-[10px] text-content-muted">Observations</span>
                  <span className="text-xs font-semibold tabular-nums text-content">
                    {tooltip.observationCount.toLocaleString()}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-content-muted">Threat</span>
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
            <div className="mt-2 border-t border-border/20 pt-1.5 text-center text-[10px] text-content-muted">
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
          <div className="w-52 rounded-lg border border-border/40 bg-gray-800 p-3 shadow-2xl shadow-black/40">
            {/* Edge type badge */}
            <div className="mb-2 flex items-center gap-2">
              <span
                className="inline-flex h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: edgeTooltip.color }}
              />
              <span className="text-xs font-medium text-content">
                {edgeTooltip.edgeType}
              </span>
            </div>

            {/* Source -> Target */}
            <div className="mb-2 flex items-center gap-1.5 text-[11px]">
              <span className="truncate font-mono text-accent">{edgeTooltip.sourceLabel}</span>
              <svg width="12" height="8" viewBox="0 0 12 8" className="shrink-0 text-content-muted">
                <path d="M0 4h9M7 1l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="truncate font-mono text-accent">{edgeTooltip.targetLabel}</span>
            </div>

            {/* Weight */}
            <div className="flex items-center justify-between border-t border-border/30 pt-2">
              <span className="text-[10px] text-content-muted">Weight</span>
              <span className="text-xs font-semibold tabular-nums text-amber-400">
                {edgeTooltip.weight.toFixed(3)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Right-click context menu */}
      {contextMenuActions && (
        <NodeContextMenu
          state={contextMenu}
          actions={contextMenuActions}
          onClose={handleCloseContextMenu}
        />
      )}

      {/* Box selection rectangle overlay */}
      {boxRect && (
        <div
          className="pointer-events-none absolute border border-cyan-400/60 bg-cyan-400/10"
          style={{
            left: boxRect.x,
            top: boxRect.y,
            width: boxRect.w,
            height: boxRect.h,
          }}
        />
      )}

      {/* Selection count badge */}
      {selectedNodes && selectedNodes.size > 0 && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-full border border-cyan-500/30 bg-surface-card px-3 py-1.5 shadow-lg backdrop-blur-sm">
            <span className="inline-flex h-2 w-2 rounded-full bg-cyan-400" />
            <span className="text-xs font-medium text-cyan-300">
              {selectedNodes.size} node{selectedNodes.size !== 1 ? 's' : ''} selected
            </span>
          </div>
        </div>
      )}
    </div>
  )
})

GlobalNetworkGraph.displayName = 'GlobalNetworkGraph'
