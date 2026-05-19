'use client'

import { useMemo, useState } from 'react'
import { LineChart, Line, ResponsiveContainer } from 'recharts'
import { EDGE_COLOR_MAP, EDGE_LABEL_MAP } from './network.constants'
import type { EdgeType } from './network.constants'
import type { NetworkGraphResponse } from './hooks/useNetworkGraph'

interface TopEdge {
  id: string
  source: string
  target: string
  edgeType: EdgeType
  weight: number
  color: string
  label: string
  /** Synthetic sparkline points (current weight as a single value if no history) */
  sparkline: { value: number }[]
}

interface Props {
  data: NetworkGraphResponse
  /** Callback when the user clicks an edge row */
  onEdgeSelect?: (source: string, target: string) => void
  /** Maximum edges to display */
  maxEdges?: number
}

function truncateId(id: string, maxLen = 12): string {
  if (id.length <= maxLen) return id
  return id.slice(0, maxLen - 1) + '\u2026'
}

/**
 * Generate synthetic sparkline data for an edge based on its weight.
 * When real historical data is available, this can be replaced with
 * actual time-series edge weights.
 */
function generateSparkline(weight: number, seed: number): { value: number }[] {
  const points: { value: number }[] = []
  let s = seed
  function nextRandom(): number {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return (s % 1000) / 1000
  }

  // Generate 8 points showing variance around the current weight
  const variance = weight * 0.3
  for (let i = 0; i < 8; i++) {
    const delta = (nextRandom() - 0.5) * 2 * variance
    const val = Math.max(0, Math.min(1, weight + delta))
    points.push({ value: val })
  }
  // Last point is the current weight
  points.push({ value: weight })

  return points
}

export function TopEdgesPanel({
  data,
  onEdgeSelect,
  maxEdges = 10,
}: Props) {
  const [collapsed, setCollapsed] = useState(true)
  const [expanded, setExpanded] = useState(false)

  const topEdges = useMemo(() => {
    if (!data || data.edges.length === 0) return []

    // Aggregate: for duplicate source-target pairs, use max weight
    const edgeMap = new Map<string, TopEdge>()

    for (const edge of data.edges) {
      const source = (edge as any).source_platform_author_id ?? edge.source
      const target = (edge as any).target_platform_author_id ?? edge.target
      const edgeType = ((edge as any).edge_type ?? edge.type) as EdgeType
      const w = typeof edge.weight === 'string' ? parseFloat(edge.weight) : edge.weight
      const key = `${source}:${target}:${edgeType}`

      const existing = edgeMap.get(key)
      if (!existing || w > existing.weight) {
        edgeMap.set(key, {
          id: key,
          source,
          target,
          edgeType,
          weight: w,
          color: EDGE_COLOR_MAP[edgeType] ?? '#6b7280',
          label: EDGE_LABEL_MAP[edgeType] ?? edgeType,
          sparkline: generateSparkline(
            w,
            source.charCodeAt(0) + target.charCodeAt(0) + Math.round(w * 1000),
          ),
        })
      }
    }

    return Array.from(edgeMap.values())
      .sort((a, b) => b.weight - a.weight)
      .slice(0, maxEdges)
  }, [data, maxEdges])

  if (topEdges.length === 0) return null

  const maxWeight = topEdges[0]?.weight ?? 1
  const displayEdges = expanded ? topEdges : topEdges.slice(0, 5)

  return (
    <div className="rounded-lg border border-gray-700/30 bg-gray-900/70 backdrop-blur-md">
      {/* Header */}
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        className={`flex w-full items-center justify-between px-4 py-2.5 transition-colors hover:bg-gray-800/30 ${collapsed ? '' : 'border-b border-gray-700/30'}`}
      >
        <div className="flex items-center gap-2">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-amber-400"
          >
            <path d="M6 3v18M18 3v18M3 12h18M3 6h18M3 18h18" />
          </svg>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-gray-400">
            Top Edges
          </h3>
          <span className="rounded bg-gray-800/80 px-1.5 py-0.5 text-[10px] tabular-nums text-gray-500">
            {topEdges.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!collapsed && topEdges.length > 5 && (
            <span
              onClick={(e) => { e.stopPropagation(); setExpanded((prev) => !prev) }}
              className="rounded px-2 py-0.5 text-[10px] text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-300"
            >
              {expanded ? 'Show less' : `Show all ${topEdges.length}`}
            </span>
          )}
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`text-gray-500 transition-transform ${collapsed ? '' : 'rotate-180'}`}
          >
            <path d="M3 4.5l3 3 3-3" />
          </svg>
        </div>
      </button>

      {/* Edge rows */}
      {!collapsed && <div className="max-h-[360px] overflow-y-auto">
        {displayEdges.map((edge, idx) => (
          <button
            key={edge.id}
            type="button"
            onClick={() => onEdgeSelect?.(edge.source, edge.target)}
            className="flex w-full items-center gap-3 border-b border-gray-800/30 px-4 py-2 text-left transition-colors last:border-b-0 hover:bg-white/[0.04]"
          >
            {/* Rank */}
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-gray-800/60 text-[10px] font-semibold tabular-nums text-gray-400">
              {idx + 1}
            </span>

            {/* Source -> Target */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate font-mono text-[11px] text-cyan-400">
                {truncateId(edge.source)}
              </span>
              <svg
                width="10"
                height="8"
                viewBox="0 0 12 8"
                className="shrink-0 text-gray-600"
              >
                <path
                  d="M0 4h9M7 1l3 3-3 3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="truncate font-mono text-[11px] text-cyan-400">
                {truncateId(edge.target)}
              </span>
            </div>

            {/* Edge type badge */}
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white"
              style={{ backgroundColor: edge.color + '40', color: edge.color }}
            >
              {edge.label.split('(')[0].trim()}
            </span>

            {/* Sparkline */}
            <div className="h-[20px] w-[48px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={edge.sparkline}>
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke={edge.color}
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Weight bar */}
            <div className="flex w-[80px] shrink-0 items-center gap-1.5">
              <div className="h-[1.5px] flex-1 overflow-hidden rounded-full bg-gray-800">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${(edge.weight / maxWeight) * 100}%`,
                    backgroundColor: edge.color,
                  }}
                />
              </div>
              <span className="w-[32px] text-right text-[10px] font-semibold tabular-nums text-gray-300">
                {edge.weight.toFixed(2)}
              </span>
            </div>
          </button>
        ))}
      </div>}
    </div>
  )
}
