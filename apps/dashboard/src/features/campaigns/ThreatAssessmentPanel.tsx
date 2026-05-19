'use client'

import type { CampaignDto } from './campaign.types'
import {
  getThreatLevel,
  THREAT_COLORS,
  THREAT_TEXT_CLASSES,
  THREAT_BG_CLASSES,
} from './campaign.types'

interface Props {
  campaign: CampaignDto
}

type SophisticationLevel = 'Low' | 'Medium' | 'High'
type PersistenceLevel = 'Transient' | 'Short-lived' | 'Sustained' | 'Persistent'
type ScaleLevel = 'Micro' | 'Small' | 'Medium' | 'Large'

interface AssessmentMetric {
  label: string
  value: string
  level: 'low' | 'medium' | 'high'
  /** 0-1 indicator fill */
  fill: number
}

function computeSophistication(campaign: CampaignDto): SophisticationLevel {
  const platformCount = campaign.platforms.length
  const coordTypes = campaign.coordination_types ?? []
  const signals = campaign.signal_flags ?? []

  const hasTextParaphrase = coordTypes.includes('co_posts_text') ||
    coordTypes.includes('co_text_paraphrase') ||
    signals.some(s => s.type === 'co_text_paraphrase')
  const hasTemporal = coordTypes.includes('co_timing') ||
    coordTypes.includes('temporal_co_action') ||
    signals.some(s => s.type === 'temporal_co_action')
  const hasStructural = coordTypes.includes('identity_match') ||
    coordTypes.includes('leiden_community') ||
    signals.some(s => s.type === 'leiden_community')

  const signalDiversity = [hasTextParaphrase, hasTemporal, hasStructural].filter(Boolean).length

  if (platformCount >= 3 && signalDiversity >= 2) return 'High'
  if (platformCount >= 2 || signalDiversity >= 1) return 'Medium'
  return 'Low'
}

function computePersistence(campaign: CampaignDto): PersistenceLevel {
  const first = new Date(campaign.first_activity_at).getTime()
  const last = new Date(campaign.last_activity_at).getTime()
  const durationHours = (last - first) / (1000 * 60 * 60)

  if (durationHours < 1) return 'Transient'
  if (durationHours < 24) return 'Short-lived'
  if (durationHours < 168) return 'Sustained'
  return 'Persistent'
}

function computeScale(accountCount: number): ScaleLevel {
  if (accountCount > 200) return 'Large'
  if (accountCount > 50) return 'Medium'
  if (accountCount >= 10) return 'Small'
  return 'Micro'
}

function getLevelThreat(level: string): 'low' | 'medium' | 'high' {
  const highValues = ['High', 'Persistent', 'Large']
  const mediumValues = ['Medium', 'Sustained', 'Small']
  if (highValues.includes(level)) return 'high'
  if (mediumValues.includes(level)) return 'medium'
  return 'low'
}

function getLevelFill(level: string): number {
  const map: Record<string, number> = {
    Low: 0.2, Medium: 0.55, High: 0.9,
    Transient: 0.15, 'Short-lived': 0.35, Sustained: 0.65, Persistent: 0.95,
    Micro: 0.1, Small: 0.4, Large: 0.95,
  }
  return map[level] ?? 0.5
}

function computeImpactStars(
  threatLevel: 'low' | 'medium' | 'high',
  sophistication: SophisticationLevel,
  persistence: PersistenceLevel,
  scale: ScaleLevel,
): number {
  const scores: Record<string, number> = {
    low: 1, medium: 2, high: 3,
    Low: 1, Medium: 2, High: 3,
    Transient: 0.5, 'Short-lived': 1, Sustained: 2, Persistent: 3,
    Micro: 0.5, Small: 1, Large: 3,
  }
  const raw =
    (scores[threatLevel] ?? 1) +
    (scores[sophistication] ?? 1) +
    (scores[persistence] ?? 1) +
    (scores[scale] ?? 1)
  // Map from range [3, 12] to [1, 5]
  return Math.max(1, Math.min(5, Math.round(((raw - 3) / 9) * 4 + 1)))
}

export function ThreatAssessmentPanel({ campaign }: Props) {
  const threatLevel = getThreatLevel(campaign.coordination_score)
  const sophistication = computeSophistication(campaign)
  const persistence = computePersistence(campaign)
  const scale = computeScale(campaign.account_count ?? 0)
  const impactStars = computeImpactStars(threatLevel, sophistication, persistence, scale)

  const metrics: AssessmentMetric[] = [
    {
      label: 'Threat Level',
      value: threatLevel.toUpperCase(),
      level: threatLevel,
      fill: campaign.coordination_score,
    },
    {
      label: 'Sophistication',
      value: sophistication,
      level: getLevelThreat(sophistication),
      fill: getLevelFill(sophistication),
    },
    {
      label: 'Persistence',
      value: persistence,
      level: getLevelThreat(persistence),
      fill: getLevelFill(persistence),
    },
    {
      label: 'Scale',
      value: scale,
      level: getLevelThreat(scale),
      fill: getLevelFill(scale),
    },
  ]

  return (
    <section
      aria-label="Threat assessment"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-4 space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-red-500/15">
            <svg
              className="h-3.5 w-3.5 text-red-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
              />
            </svg>
          </div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
            Threat Assessment
          </h3>
        </div>
        <span
          className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${THREAT_BG_CLASSES[threatLevel]}/15 ${THREAT_TEXT_CLASSES[threatLevel]}`}
        >
          {threatLevel}
        </span>
      </div>

      {/* Metrics rows */}
      <div className="space-y-3">
        {metrics.map((metric) => (
          <div key={metric.label} className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500">{metric.label}</span>
              <span
                className={`text-xs font-mono font-semibold ${THREAT_TEXT_CLASSES[metric.level]}`}
              >
                {metric.value}
              </span>
            </div>
            <div className="h-[1.5px] w-full overflow-hidden rounded-full bg-gray-800">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${Math.round(metric.fill * 100)}%`,
                  backgroundColor: THREAT_COLORS[metric.level],
                }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Estimated Impact */}
      <div className="rounded-md bg-white/[0.02] px-3 py-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs text-gray-500">Estimated Impact</span>
          <div className="flex items-center gap-0.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <svg
                key={i}
                className={`h-4 w-4 ${i < impactStars ? 'text-amber-400' : 'text-gray-700'}`}
                fill={i < impactStars ? 'currentColor' : 'none'}
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={i < impactStars ? 0 : 1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
                />
              </svg>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
