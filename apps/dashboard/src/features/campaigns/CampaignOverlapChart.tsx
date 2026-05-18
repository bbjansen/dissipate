'use client'

import { useMemo, useState } from 'react'
import type { RelatedCampaignDto } from './campaign.types'
import { getThreatLevel, THREAT_COLORS } from './campaign.types'

interface OverlapPair {
  campaignA: string
  campaignB: string
  nameA: string
  nameB: string
  sharedCount: number
}

interface BubbleData {
  id: string
  name: string
  accountCount: number
  coordinationScore: number
  x: number
  y: number
  radius: number
}

interface Props {
  currentCampaign: {
    campaign_id: string
    name: string | null
    slug: string
    account_count: number
    coordination_score: number
    platforms: string[]
    primary_narratives: string[] | null
    primary_hashtags: string[] | null
  }
  relatedCampaigns: RelatedCampaignDto[]
}

/**
 * Estimates shared account count between two campaigns based on their
 * similarity score and account counts. In production this would come
 * from a dedicated overlap API endpoint.
 */
function estimateSharedAccounts(
  countA: number,
  countB: number,
  similarityScore: number,
): number {
  const minCount = Math.min(countA, countB)
  return Math.round(minCount * similarityScore * 0.6)
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function CampaignOverlapChart({ currentCampaign, relatedCampaigns }: Props) {
  const [hoveredPair, setHoveredPair] = useState<OverlapPair | null>(null)
  const [hoveredBubble, setHoveredBubble] = useState<string | null>(null)

  const { bubbles, overlaps } = useMemo(() => {
    if (relatedCampaigns.length === 0) return { bubbles: [], overlaps: [] }

    // Include current campaign + up to 6 related for readability
    const campaigns = [
      {
        id: currentCampaign.campaign_id,
        name: currentCampaign.name ?? `Campaign ${currentCampaign.slug}`,
        accountCount: currentCampaign.account_count,
        coordinationScore: currentCampaign.coordination_score,
        similarityScore: 1,
      },
      ...relatedCampaigns.slice(0, 6).map((r) => ({
        id: r.campaign_id,
        name: r.name ?? `Campaign ${r.slug}`,
        accountCount: Math.max(5, Math.round(currentCampaign.account_count * r.similarity_score * 0.8)),
        coordinationScore: r.coordination_score,
        similarityScore: r.similarity_score,
      })),
    ]

    const svgW = 560
    const svgH = 320
    const centerX = svgW / 2
    const centerY = svgH / 2
    const maxRadius = 55
    const minRadius = 18
    const maxAccounts = Math.max(...campaigns.map((c) => c.accountCount))

    // Arrange in a circle around center, with the current campaign at center
    const bubbleData: BubbleData[] = campaigns.map((c, i) => {
      const ratio = maxAccounts > 0 ? c.accountCount / maxAccounts : 0.5
      const radius = minRadius + ratio * (maxRadius - minRadius)

      let x: number
      let y: number
      if (i === 0) {
        x = centerX
        y = centerY
      } else {
        const angle = ((i - 1) / (campaigns.length - 1)) * Math.PI * 2 - Math.PI / 2
        const orbitRadius = 100 + radius * 0.5
        x = centerX + Math.cos(angle) * orbitRadius
        y = centerY + Math.sin(angle) * orbitRadius
      }

      return {
        id: c.id,
        name: c.name,
        accountCount: c.accountCount,
        coordinationScore: c.coordinationScore,
        x: clamp(x, radius + 10, svgW - radius - 10),
        y: clamp(y, radius + 10, svgH - radius - 10),
        radius,
      }
    })

    // Compute overlaps between current campaign and each related
    const overlapPairs: OverlapPair[] = []
    for (let i = 1; i < campaigns.length; i++) {
      const shared = estimateSharedAccounts(
        campaigns[0].accountCount,
        campaigns[i].accountCount,
        campaigns[i].similarityScore,
      )
      if (shared > 0) {
        overlapPairs.push({
          campaignA: campaigns[0].id,
          campaignB: campaigns[i].id,
          nameA: campaigns[0].name,
          nameB: campaigns[i].name,
          sharedCount: shared,
        })
      }
    }

    // Also check overlap between related campaigns
    for (let i = 1; i < campaigns.length; i++) {
      for (let j = i + 1; j < campaigns.length; j++) {
        const sim = Math.min(campaigns[i].similarityScore, campaigns[j].similarityScore)
        const shared = estimateSharedAccounts(
          campaigns[i].accountCount,
          campaigns[j].accountCount,
          sim * 0.5,
        )
        if (shared > 0) {
          overlapPairs.push({
            campaignA: campaigns[i].id,
            campaignB: campaigns[j].id,
            nameA: campaigns[i].name,
            nameB: campaigns[j].name,
            sharedCount: shared,
          })
        }
      }
    }

    return { bubbles: bubbleData, overlaps: overlapPairs }
  }, [currentCampaign, relatedCampaigns])

  if (relatedCampaigns.length === 0) {
    return null
  }

  const svgW = 560
  const svgH = 320

  const bubbleMap = new Map(bubbles.map((b) => [b.id, b]))

  return (
    <section
      aria-label="Campaign account overlap"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-3"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Account Overlap
        </h3>
        <span className="text-[10px] text-gray-600">
          Bubble size = account count, lines = shared accounts
        </span>
      </div>

      <svg
        width="100%"
        height={svgH}
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="overflow-visible"
      >
        <defs>
          <filter id="overlap-glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Connection lines with shared count labels */}
        {overlaps.map((overlap) => {
          const a = bubbleMap.get(overlap.campaignA)
          const b = bubbleMap.get(overlap.campaignB)
          if (!a || !b) return null

          const isHovered =
            hoveredPair?.campaignA === overlap.campaignA &&
            hoveredPair?.campaignB === overlap.campaignB
          const isBubbleHovered =
            hoveredBubble === overlap.campaignA ||
            hoveredBubble === overlap.campaignB

          const midX = (a.x + b.x) / 2
          const midY = (a.y + b.y) / 2
          const maxShared = Math.max(...overlaps.map((o) => o.sharedCount))
          const thickness = maxShared > 0
            ? 1 + (overlap.sharedCount / maxShared) * 4
            : 2

          return (
            <g
              key={`${overlap.campaignA}-${overlap.campaignB}`}
              onMouseEnter={() => setHoveredPair(overlap)}
              onMouseLeave={() => setHoveredPair(null)}
              className="cursor-pointer"
            >
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={isHovered || isBubbleHovered ? '#22d3ee' : '#374151'}
                strokeWidth={isHovered || isBubbleHovered ? thickness + 1 : thickness}
                strokeOpacity={isHovered || isBubbleHovered ? 0.9 : 0.4}
                strokeDasharray={isHovered || isBubbleHovered ? undefined : '4 3'}
              />
              {/* Shared count label at midpoint */}
              <rect
                x={midX - 16}
                y={midY - 8}
                width={32}
                height={16}
                rx={4}
                fill={isHovered || isBubbleHovered ? '#164e63' : '#1f2937'}
                fillOpacity={isHovered || isBubbleHovered ? 0.95 : 0.8}
              />
              <text
                x={midX}
                y={midY + 4}
                textAnchor="middle"
                className="text-[10px] font-semibold"
                fill={isHovered || isBubbleHovered ? '#22d3ee' : '#9ca3af'}
              >
                {overlap.sharedCount}
              </text>
            </g>
          )
        })}

        {/* Campaign bubbles */}
        {bubbles.map((bubble, idx) => {
          const threatLevel = getThreatLevel(bubble.coordinationScore)
          const color = THREAT_COLORS[threatLevel]
          const isCenter = idx === 0
          const isHovered = hoveredBubble === bubble.id

          return (
            <g
              key={bubble.id}
              onMouseEnter={() => setHoveredBubble(bubble.id)}
              onMouseLeave={() => setHoveredBubble(null)}
              className="cursor-pointer"
            >
              {/* Glow for center node */}
              {isCenter && (
                <circle
                  cx={bubble.x}
                  cy={bubble.y}
                  r={bubble.radius + 4}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  strokeOpacity={0.3}
                  filter="url(#overlap-glow)"
                />
              )}
              {/* Main bubble */}
              <circle
                cx={bubble.x}
                cy={bubble.y}
                r={isHovered ? bubble.radius + 3 : bubble.radius}
                fill={color}
                fillOpacity={isHovered ? 0.35 : 0.2}
                stroke={isHovered ? '#22d3ee' : color}
                strokeWidth={isCenter ? 2.5 : 1.5}
                strokeOpacity={isHovered ? 1 : 0.6}
                className="transition-all duration-150"
              />
              {/* Name label */}
              <text
                x={bubble.x}
                y={bubble.y - 6}
                textAnchor="middle"
                fill={isCenter ? '#22d3ee' : '#e5e7eb'}
                className="text-[11px] font-semibold"
                style={{ pointerEvents: 'none' }}
              >
                {bubble.name.length > 16 ? bubble.name.slice(0, 15) + '\u2026' : bubble.name}
              </text>
              {/* Account count */}
              <text
                x={bubble.x}
                y={bubble.y + 8}
                textAnchor="middle"
                fill="#9ca3af"
                className="text-[10px]"
                style={{ pointerEvents: 'none' }}
              >
                {bubble.accountCount} accts
              </text>
              {/* Coordination score */}
              <text
                x={bubble.x}
                y={bubble.y + 20}
                textAnchor="middle"
                fill={color}
                className="text-[9px] font-semibold"
                style={{ pointerEvents: 'none' }}
              >
                {Math.round(bubble.coordinationScore * 100)}% coord
              </text>
            </g>
          )
        })}
      </svg>

      {/* Hover detail tooltip */}
      {hoveredPair && (
        <div className="rounded-md bg-gray-800/80 px-3 py-2 text-xs">
          <span className="font-mono text-cyan-300">{hoveredPair.nameA}</span>
          <span className="mx-2 text-gray-500">&harr;</span>
          <span className="font-mono text-cyan-300">{hoveredPair.nameB}</span>
          <span className="mx-2 text-gray-600">|</span>
          <span className="font-semibold text-amber-400">
            {hoveredPair.sharedCount} shared accounts
          </span>
        </div>
      )}
    </section>
  )
}
