'use client'

import type { CampaignDto } from './campaign.types'

interface EvolutionEvent {
  label: string
  timestamp: string
  type: 'first_activity' | 'peak_activity' | 'confirmed' | 'last_activity' | 'state_transition'
}

const EVENT_COLORS: Record<EvolutionEvent['type'], string> = {
  first_activity: '#22c55e',
  peak_activity: '#ef4444',
  confirmed: '#a855f7',
  last_activity: '#6b7280',
  state_transition: '#06b6d4',
}

const EVENT_LABELS: Record<EvolutionEvent['type'], string> = {
  first_activity: 'First Activity',
  peak_activity: 'Peak Activity',
  confirmed: 'Confirmed',
  last_activity: 'Last Activity',
  state_transition: 'State Change',
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function buildEvents(campaign: CampaignDto): EvolutionEvent[] {
  const events: EvolutionEvent[] = []

  if (campaign.first_activity_at) {
    events.push({
      label: 'First Activity',
      timestamp: campaign.first_activity_at,
      type: 'first_activity',
    })
  }

  if (campaign.status === 'detected' || campaign.status === 'under_review' || campaign.status === 'confirmed') {
    const detectedTs = campaign.first_activity_at
    if (detectedTs) {
      events.push({
        label: `Status: ${campaign.status.replace(/_/g, ' ')}`,
        timestamp: detectedTs,
        type: 'state_transition',
      })
    }
  }

  if (campaign.peak_activity_at) {
    events.push({
      label: 'Peak Activity',
      timestamp: campaign.peak_activity_at,
      type: 'peak_activity',
    })
  }

  if (campaign.confirmed_at) {
    events.push({
      label: 'Confirmed',
      timestamp: campaign.confirmed_at,
      type: 'confirmed',
    })
  }

  if (campaign.last_activity_at && campaign.last_activity_at !== campaign.first_activity_at) {
    events.push({
      label: 'Last Activity',
      timestamp: campaign.last_activity_at,
      type: 'last_activity',
    })
  }

  // Deduplicate events at the same timestamp with the same type
  const seen = new Set<string>()
  const unique = events.filter(e => {
    const key = `${e.type}:${e.timestamp}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  // Sort chronologically
  unique.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())

  return unique
}

interface Props {
  campaign: CampaignDto
}

export function CampaignEvolutionTimeline({ campaign }: Props) {
  const events = buildEvents(campaign)

  if (events.length === 0) {
    return null
  }

  return (
    <section
      aria-label="Campaign evolution timeline"
      className="rounded-lg border border-gray-800 bg-gray-900/80 px-5 py-4"
    >
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-400">
        Campaign Evolution
      </h3>

      <div className="overflow-x-auto">
        <div
          className="relative flex items-start gap-0"
          style={{ minWidth: events.length > 4 ? `${events.length * 160}px` : '100%' }}
        >
          {/* Gradient connector line */}
          <div
            className="absolute top-[11px] left-[12px] h-[3px] rounded-full"
            style={{
              right: '12px',
              background: 'linear-gradient(to right, #06b6d4, #374151)',
            }}
          />

          {events.map((event, idx) => {
            const color = EVENT_COLORS[event.type]
            const isFirst = idx === 0
            const isLast = idx === events.length - 1

            return (
              <div
                key={`${event.type}-${event.timestamp}-${idx}`}
                className="relative flex flex-col items-center"
                style={{
                  flex: events.length <= 4 ? '1 1 0%' : '0 0 160px',
                  ...(isFirst ? { alignItems: 'flex-start' } : {}),
                  ...(isLast ? { alignItems: 'flex-end' } : {}),
                }}
              >
                {/* Dot */}
                <div
                  className="relative z-10 h-[24px] w-[24px] rounded-full border-2 border-gray-900 flex items-center justify-center"
                  style={{ backgroundColor: `${color}20` }}
                >
                  <div
                    className="h-[10px] w-[10px] rounded-full"
                    style={{
                      backgroundColor: color,
                      boxShadow: `0 0 8px ${color}80`,
                    }}
                  />
                </div>

                {/* Label and timestamp */}
                <div
                  className="mt-2 flex flex-col gap-0.5"
                  style={{
                    alignItems: isFirst ? 'flex-start' : isLast ? 'flex-end' : 'center',
                  }}
                >
                  <span
                    className="text-xs font-medium whitespace-nowrap"
                    style={{ color }}
                  >
                    {event.label}
                  </span>
                  <span className="text-[10px] text-gray-500 whitespace-nowrap">
                    {formatTimestamp(event.timestamp)}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-gray-800 pt-2">
        {Object.entries(EVENT_LABELS).map(([type, label]) => {
          const hasEvent = events.some(e => e.type === type)
          if (!hasEvent) return null
          return (
            <span key={type} className="flex items-center gap-1.5 text-[10px] text-gray-500">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: EVENT_COLORS[type as EvolutionEvent['type']] }}
              />
              {label}
            </span>
          )
        })}
      </div>
    </section>
  )
}
