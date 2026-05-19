'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import MultiGraph from 'graphology'
import forceAtlas2 from 'graphology-layout-forceatlas2'
import type { CoOccurrence } from './hooks/useEntities'
import { ENTITY_TYPE_COLORS } from './EntityGraph'

function entityColor(type: string | null | undefined): string {
  if (!type) return '#6b7280'
  return ENTITY_TYPE_COLORS[type] ?? '#6b7280'
}

function coocNodeSize(count: number, maxCount: number): number {
  if (maxCount <= 0) return 6
  const ratio = count / maxCount
  return Math.max(5, Math.min(22, 5 + ratio * 17))
}

function edgeThickness(count: number, maxCount: number): number {
  if (maxCount <= 0) return 1
  const ratio = count / maxCount
  return Math.max(1, Math.min(6, 1 + ratio * 5))
}

function truncateLabel(label: string | null | undefined, maxLen = 18): string {
  if (!label) return '--'
  if (label.length <= maxLen) return label
  return label.slice(0, maxLen - 1) + '\u2026'
}

interface TooltipState {
  visible: boolean
  x: number
  y: number
  name: string
  type: string
  count: number
}

const TOOLTIP_INITIAL: TooltipState = {
  visible: false,
  x: 0,
  y: 0,
  name: '',
  type: '',
  count: 0,
}

interface Props {
  entityId: string
  entityName: string
  entityType: string
  coOccurrences: CoOccurrence[]
}

export function EntityCoOccurrenceGraph({
  entityId,
  entityName,
  entityType,
  coOccurrences,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const sigmaRef = useRef<any>(null)
  const router = useRouter()
  const [tooltip, setTooltip] = useState<TooltipState>(TOOLTIP_INITIAL)

  const handleNodeClick = useCallback(
    (nodeId: string) => {
      if (nodeId === entityId) return
      router.push(`/entities/${encodeURIComponent(nodeId)}`)
    },
    [router, entityId],
  )

  useEffect(() => {
    const container = containerRef.current
    if (!container || coOccurrences.length === 0) return
    if (typeof window === 'undefined') return

    const maxCount = Math.max(...coOccurrences.map((c) => c.co_occurrence_count), 1)

    const graph = new MultiGraph({ multi: true })

    // Center node -- the entity itself
    graph.addNode(entityId, {
      label: truncateLabel(entityName),
      x: 0,
      y: 0,
      size: 24,
      color: entityColor(entityType),
      entity_name: entityName,
      entity_type: entityType ?? 'unknown',
      co_occurrence_count: 0,
      isCenter: true,
    })

    // Surrounding co-occurring entity nodes
    const limitedCoOccurrences = coOccurrences.slice(0, 40)
    for (const cooc of limitedCoOccurrences) {
      if (graph.hasNode(cooc.entity_id)) continue
      const angle = Math.random() * 2 * Math.PI
      const radius = 30 + Math.random() * 70
      graph.addNode(cooc.entity_id, {
        label: truncateLabel(cooc.name ?? cooc.entity_name),
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        size: coocNodeSize(cooc.co_occurrence_count, maxCount),
        color: entityColor(cooc.entity_type),
        entity_name: cooc.name ?? cooc.entity_name,
        entity_type: cooc.entity_type ?? 'unknown',
        co_occurrence_count: cooc.co_occurrence_count,
        isCenter: false,
      })

      graph.addEdge(entityId, cooc.entity_id, {
        color: '#374151',
        size: edgeThickness(cooc.co_occurrence_count, maxCount),
      })
    }

    if (graph.order > 1) {
      forceAtlas2.assign(graph, {
        iterations: 200,
        settings: {
          gravity: 0.08,
          scalingRatio: 8,
          strongGravityMode: true,
          barnesHutOptimize: graph.order > 30,
          barnesHutTheta: 0.5,
          slowDown: 2,
          adjustSizes: true,
        },
      })
    }

    let renderer: any = null
    let cancelled = false

    ;(async () => {
      const { default: Sigma } = await import('sigma')
      if (cancelled || !container.isConnected) return

      renderer = new Sigma(graph, container, {
        renderEdgeLabels: false,
        defaultEdgeType: 'line',
        defaultEdgeColor: '#1f2937',
        labelColor: { color: '#d1d5db' },
        labelFont: 'JetBrains Mono, Menlo, monospace',
        labelSize: 11,
        labelRenderedSizeThreshold: 3,
        allowInvalidContainer: true,
        zIndex: true,
      })

      renderer.on('enterNode', ({ node }: { node: string }) => {
        const attrs = graph.getNodeAttributes(node)
        const display = renderer.getNodeDisplayData(node)
        if (!display) return
        const vp = renderer.graphToViewport({ x: display.x, y: display.y })
        setTooltip({
          visible: true,
          x: vp.x,
          y: vp.y - display.size - 10,
          name: (attrs.entity_name as string) ?? node,
          type: (attrs.entity_type as string) ?? 'unknown',
          count: (attrs.co_occurrence_count as number) ?? 0,
        })
        renderer.getContainer().style.cursor = 'pointer'
      })

      renderer.on('leaveNode', () => {
        setTooltip(TOOLTIP_INITIAL)
        renderer.getContainer().style.cursor = 'default'
      })

      renderer.on('clickNode', ({ node }: { node: string }) => {
        handleNodeClick(node)
      })

      sigmaRef.current = renderer
    })()

    return () => {
      cancelled = true
      renderer?.kill()
      sigmaRef.current = null
    }
  }, [entityId, entityName, entityType, coOccurrences, handleNodeClick])

  if (coOccurrences.length === 0) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-5">
        <div className="mb-3 flex items-center gap-2">
          <svg className="h-4 w-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v4m0 12v4m-7.07-2.93l2.83-2.83m8.48-8.48l2.83-2.83M2 12h4m12 0h4m-2.93 7.07l-2.83-2.83M6.76 6.76L3.93 3.93" />
          </svg>
          <h2 className="text-sm font-semibold text-gray-200">Co-occurrence Network</h2>
        </div>
        <div className="flex h-48 items-center justify-center text-sm text-gray-600">
          No co-occurrence data available
        </div>
      </div>
    )
  }

  const typeBadgeColor = entityColor(tooltip.type)

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800/60 px-5 py-3">
        <div className="flex items-center gap-2">
          <svg className="h-4 w-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v4m0 12v4m-7.07-2.93l2.83-2.83m8.48-8.48l2.83-2.83M2 12h4m12 0h4m-2.93 7.07l-2.83-2.83M6.76 6.76L3.93 3.93" />
          </svg>
          <h2 className="text-sm font-semibold text-gray-200">Co-occurrence Network</h2>
          <span className="ml-auto text-[10px] text-gray-600">
            click a node to inspect
          </span>
        </div>
      </div>
      <div className="relative" style={{ height: 420 }}>
        <div
          ref={containerRef}
          className="h-full w-full"
          style={{ backgroundColor: '#030712' }}
        />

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
            <div className="w-52 rounded-lg border border-gray-700/40 bg-gray-900/95 p-3 shadow-2xl shadow-black/40 backdrop-blur-md">
              <div className="mb-2 flex items-center gap-2">
                <span
                  className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white"
                  style={{ backgroundColor: typeBadgeColor }}
                >
                  {tooltip.type.replace(/_/g, ' ')}
                </span>
              </div>
              <p className="mb-2 truncate text-xs font-medium text-gray-200">
                {tooltip.name}
              </p>
              {tooltip.count > 0 && (
                <div className="flex items-center justify-between border-t border-gray-700/30 pt-2">
                  <span className="text-[10px] text-gray-500">Co-occurrences</span>
                  <span className="text-xs font-semibold tabular-nums text-amber-400">
                    {tooltip.count.toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
