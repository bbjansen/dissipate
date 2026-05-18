'use client'

import { useMemo, useState } from 'react'
import type { GraphDto } from '@/features/network/network.util'

interface PlatformPair {
  platformA: string
  platformB: string
  edgeCount: number
}

interface ChordArc {
  platform: string
  startAngle: number
  endAngle: number
  color: string
  edgeCount: number
}

interface ChordLink {
  source: { platform: string; startAngle: number; endAngle: number }
  target: { platform: string; startAngle: number; endAngle: number }
  edgeCount: number
}

interface Props {
  graphData: GraphDto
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
  threads: '#9ca3af',
  unknown: '#6b7280',
}

function getPlatformColor(platform: string): string {
  return PLATFORM_COLORS[platform.toLowerCase()] ?? '#6b7280'
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const angleRad = ((angleDeg - 90) * Math.PI) / 180
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  }
}

function arcPath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = polarToCartesian(cx, cy, r, endAngle)
  const end = polarToCartesian(cx, cy, r, startAngle)
  const largeArcFlag = endAngle - startAngle > 180 ? 1 : 0
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`
}

function chordPath(
  cx: number,
  cy: number,
  r: number,
  sourceStart: number,
  sourceEnd: number,
  targetStart: number,
  targetEnd: number,
): string {
  const s1 = polarToCartesian(cx, cy, r, sourceStart)
  const s2 = polarToCartesian(cx, cy, r, sourceEnd)
  const t1 = polarToCartesian(cx, cy, r, targetStart)
  const t2 = polarToCartesian(cx, cy, r, targetEnd)

  const largeArcSource = sourceEnd - sourceStart > 180 ? 1 : 0
  const largeArcTarget = targetEnd - targetStart > 180 ? 1 : 0

  return [
    `M ${s1.x} ${s1.y}`,
    `A ${r} ${r} 0 ${largeArcSource} 1 ${s2.x} ${s2.y}`,
    `Q ${cx} ${cy} ${t1.x} ${t1.y}`,
    `A ${r} ${r} 0 ${largeArcTarget} 1 ${t2.x} ${t2.y}`,
    `Q ${cx} ${cy} ${s1.x} ${s1.y}`,
    'Z',
  ].join(' ')
}

export function PlatformFlowChart({ graphData }: Props) {
  const [hoveredLink, setHoveredLink] = useState<PlatformPair | null>(null)
  const [hoveredArc, setHoveredArc] = useState<string | null>(null)

  const { arcs, links, platformPairs, totalCrossEdges } = useMemo(() => {
    if (graphData.nodes.length === 0 || graphData.edges.length === 0) {
      return { arcs: [], links: [], platformPairs: [], totalCrossEdges: 0 }
    }

    // Build node platform lookup
    const nodePlatform = new Map<string, string>()
    for (const node of graphData.nodes) {
      nodePlatform.set(node.id, (node.platform ?? 'unknown').toLowerCase())
    }

    // Count cross-platform edges
    const pairCounts = new Map<string, number>()
    const platformEdgeTotals = new Map<string, number>()
    let totalCross = 0

    for (const edge of graphData.edges) {
      const pA = nodePlatform.get(edge.source) ?? 'unknown'
      const pB = nodePlatform.get(edge.target) ?? 'unknown'
      if (pA === pB) continue

      totalCross++
      const key = [pA, pB].sort().join('|')
      pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1)
      platformEdgeTotals.set(pA, (platformEdgeTotals.get(pA) ?? 0) + 1)
      platformEdgeTotals.set(pB, (platformEdgeTotals.get(pB) ?? 0) + 1)
    }

    if (totalCross === 0) {
      return { arcs: [], links: [], platformPairs: [], totalCrossEdges: 0 }
    }

    // Sorted platforms by total edges for consistent layout
    const platforms = Array.from(platformEdgeTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([p]) => p)

    // Build arcs
    const totalWeight = Array.from(platformEdgeTotals.values()).reduce((a, b) => a + b, 0)
    const gapDegrees = 6
    const totalGap = gapDegrees * platforms.length
    const availableDegrees = 360 - totalGap

    let currentAngle = 0
    const arcData: ChordArc[] = []
    const arcLookup = new Map<string, { start: number; end: number; span: number }>()

    for (const platform of platforms) {
      const weight = platformEdgeTotals.get(platform) ?? 0
      const span = Math.max(8, (weight / totalWeight) * availableDegrees)
      const start = currentAngle
      const end = currentAngle + span

      arcData.push({
        platform,
        startAngle: start,
        endAngle: end,
        color: getPlatformColor(platform),
        edgeCount: weight,
      })
      arcLookup.set(platform, { start, end, span })
      currentAngle = end + gapDegrees
    }

    // Build chord links
    // Each platform's arc span is subdivided proportionally among its connections
    const platformSubAngle = new Map<string, number>()
    for (const platform of platforms) {
      const arc = arcLookup.get(platform)!
      platformSubAngle.set(platform, arc.start)
    }

    const pairsArray: PlatformPair[] = Array.from(pairCounts.entries())
      .map(([key, count]) => {
        const [pA, pB] = key.split('|')
        return { platformA: pA, platformB: pB, edgeCount: count }
      })
      .sort((a, b) => b.edgeCount - a.edgeCount)

    const chordLinks: ChordLink[] = []
    for (const pair of pairsArray) {
      const arcA = arcLookup.get(pair.platformA)
      const arcB = arcLookup.get(pair.platformB)
      if (!arcA || !arcB) continue

      const totalA = platformEdgeTotals.get(pair.platformA) ?? 1
      const totalB = platformEdgeTotals.get(pair.platformB) ?? 1

      const spanA = (pair.edgeCount / totalA) * arcA.span
      const spanB = (pair.edgeCount / totalB) * arcB.span

      const startA = platformSubAngle.get(pair.platformA) ?? arcA.start
      const startB = platformSubAngle.get(pair.platformB) ?? arcB.start

      chordLinks.push({
        source: {
          platform: pair.platformA,
          startAngle: startA,
          endAngle: startA + spanA,
        },
        target: {
          platform: pair.platformB,
          startAngle: startB,
          endAngle: startB + spanB,
        },
        edgeCount: pair.edgeCount,
      })

      platformSubAngle.set(pair.platformA, startA + spanA)
      platformSubAngle.set(pair.platformB, startB + spanB)
    }

    return { arcs: arcData, links: chordLinks, platformPairs: pairsArray, totalCrossEdges: totalCross }
  }, [graphData])

  if (arcs.length === 0) {
    return (
      <section
        aria-label="Platform coordination flow"
        className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-3"
      >
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Cross-Platform Flow
        </h3>
        <div className="flex h-32 flex-col items-center justify-center text-center">
          <svg
            className="mb-2 h-8 w-8 text-gray-700"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
            />
          </svg>
          <p className="text-sm text-gray-500">No cross-platform edges</p>
          <p className="mt-1 text-xs text-gray-600">
            All coordination occurs within single platforms
          </p>
        </div>
      </section>
    )
  }

  const svgSize = 360
  const cx = svgSize / 2
  const cy = svgSize / 2
  const outerRadius = 140
  const innerRadius = 130
  const labelRadius = 155

  return (
    <section
      aria-label="Platform coordination flow"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-3"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Cross-Platform Flow
        </h3>
        <span className="rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-medium text-gray-400">
          {totalCrossEdges} cross-platform edges
        </span>
      </div>

      <div className="flex items-start gap-4">
        <svg
          width="100%"
          height={svgSize}
          viewBox={`0 0 ${svgSize} ${svgSize}`}
          className="flex-1 overflow-visible"
        >
          {/* Chord links */}
          {links.map((link, i) => {
            const isHovered =
              hoveredLink?.platformA === link.source.platform &&
              hoveredLink?.platformB === link.target.platform
            const isArcHovered =
              hoveredArc === link.source.platform ||
              hoveredArc === link.target.platform

            const sourceColor = getPlatformColor(link.source.platform)
            const targetColor = getPlatformColor(link.target.platform)

            return (
              <path
                key={i}
                d={chordPath(
                  cx, cy, innerRadius,
                  link.source.startAngle,
                  link.source.endAngle,
                  link.target.startAngle,
                  link.target.endAngle,
                )}
                fill={isHovered ? '#22d3ee' : sourceColor}
                fillOpacity={isHovered ? 0.5 : isArcHovered ? 0.25 : 0.12}
                stroke={isHovered ? '#22d3ee' : 'transparent'}
                strokeWidth={isHovered ? 1 : 0}
                onMouseEnter={() =>
                  setHoveredLink({
                    platformA: link.source.platform,
                    platformB: link.target.platform,
                    edgeCount: link.edgeCount,
                  })
                }
                onMouseLeave={() => setHoveredLink(null)}
                className="cursor-pointer transition-all duration-150"
              />
            )
          })}

          {/* Platform arcs */}
          {arcs.map((arc) => {
            const isHovered = hoveredArc === arc.platform
            const midAngle = (arc.startAngle + arc.endAngle) / 2
            const labelPos = polarToCartesian(cx, cy, labelRadius, midAngle)

            return (
              <g
                key={arc.platform}
                onMouseEnter={() => setHoveredArc(arc.platform)}
                onMouseLeave={() => setHoveredArc(null)}
                className="cursor-pointer"
              >
                <path
                  d={arcPath(cx, cy, outerRadius, arc.startAngle, arc.endAngle)}
                  fill="none"
                  stroke={isHovered ? '#22d3ee' : arc.color}
                  strokeWidth={isHovered ? 12 : 8}
                  strokeLinecap="round"
                  className="transition-all duration-150"
                />
                {/* Platform label */}
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isHovered ? '#22d3ee' : '#d1d5db'}
                  className="text-[11px] font-semibold capitalize"
                  style={{ pointerEvents: 'none' }}
                >
                  {arc.platform}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/* Hover tooltip */}
      {hoveredLink && (
        <div className="rounded-md bg-gray-800/80 px-3 py-2 text-xs">
          <span
            className="font-semibold capitalize"
            style={{ color: getPlatformColor(hoveredLink.platformA) }}
          >
            {hoveredLink.platformA}
          </span>
          <span className="mx-2 text-gray-500">&harr;</span>
          <span
            className="font-semibold capitalize"
            style={{ color: getPlatformColor(hoveredLink.platformB) }}
          >
            {hoveredLink.platformB}
          </span>
          <span className="mx-2 text-gray-600">|</span>
          <span className="font-semibold text-cyan-400">
            {hoveredLink.edgeCount} coordination edges
          </span>
        </div>
      )}

      {hoveredArc && !hoveredLink && (
        <div className="rounded-md bg-gray-800/80 px-3 py-2 text-xs">
          <span
            className="font-semibold capitalize"
            style={{ color: getPlatformColor(hoveredArc) }}
          >
            {hoveredArc}
          </span>
          <span className="mx-2 text-gray-600">|</span>
          <span className="text-gray-300">
            {arcs.find((a) => a.platform === hoveredArc)?.edgeCount ?? 0} cross-platform edges
          </span>
        </div>
      )}
    </section>
  )
}
