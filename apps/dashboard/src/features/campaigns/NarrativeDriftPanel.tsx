'use client'

import type { CampaignDto } from './campaign.types'

type TimeSegment = 'early' | 'peak' | 'late'

interface SegmentData {
  segment: TimeSegment
  label: string
  dateRange: string
  narratives: NarrativeTag[]
  hashtags: HashtagTag[]
}

interface NarrativeTag {
  text: string
  status: 'active' | 'new' | 'dropped'
}

interface HashtagTag {
  text: string
  status: 'active' | 'new' | 'dropped'
}

const SEGMENT_COLORS: Record<TimeSegment, string> = {
  early: '#22c55e',
  peak: '#ef4444',
  late: '#6b7280',
}

const SEGMENT_LABELS: Record<TimeSegment, string> = {
  early: 'Early Phase',
  peak: 'Peak Phase',
  late: 'Late Phase',
}

function formatDateShort(iso: string | null): string {
  if (!iso) return '--'
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

function buildSegments(campaign: CampaignDto): SegmentData[] {
  const narratives = campaign.primary_narratives ?? []
  const hashtags = campaign.primary_hashtags ?? []

  const firstDate = formatDateShort(campaign.first_activity_at)
  const peakDate = formatDateShort(campaign.peak_activity_at)
  const lastDate = formatDateShort(campaign.last_activity_at)

  const hasPeak = Boolean(campaign.peak_activity_at)

  // With current data we show all narratives/hashtags across segments.
  // The UI framework supports per-segment breakdowns when the backend
  // provides historical narrative data. For now, we simulate drift by
  // showing the full set with status markers that indicate the display
  // framework is ready for real per-segment data.

  const segments: SegmentData[] = []

  // Early phase: first_activity -> peak (or midpoint to last)
  segments.push({
    segment: 'early',
    label: SEGMENT_LABELS.early,
    dateRange: hasPeak
      ? `${firstDate} - ${peakDate}`
      : `${firstDate} - ${lastDate}`,
    narratives: narratives.map(n => ({ text: n, status: 'active' })),
    hashtags: hashtags.map(h => ({ text: h, status: 'active' })),
  })

  // Peak phase: around peak_activity
  if (hasPeak) {
    segments.push({
      segment: 'peak',
      label: SEGMENT_LABELS.peak,
      dateRange: peakDate,
      narratives: narratives.map(n => ({ text: n, status: 'active' })),
      hashtags: hashtags.map(h => ({ text: h, status: 'active' })),
    })
  }

  // Late phase: peak (or midpoint) -> last_activity
  if (campaign.last_activity_at !== campaign.first_activity_at) {
    segments.push({
      segment: 'late',
      label: SEGMENT_LABELS.late,
      dateRange: hasPeak
        ? `${peakDate} - ${lastDate}`
        : lastDate,
      narratives: narratives.map(n => ({ text: n, status: 'active' })),
      hashtags: hashtags.map(h => ({ text: h, status: 'active' })),
    })
  }

  return segments
}

function TagBadge({ text, status, prefix }: { text: string; status: NarrativeTag['status']; prefix?: string }) {
  const isNew = status === 'new'
  const isDropped = status === 'dropped'

  return (
    <span
      className={[
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1',
        isNew
          ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/40'
          : isDropped
            ? 'bg-red-500/10 text-red-400/60 ring-red-500/30 line-through'
            : prefix
              ? 'bg-blue-900/30 text-blue-300 ring-blue-800/40'
              : 'bg-gray-800 text-gray-300 ring-gray-700',
      ].join(' ')}
    >
      {isNew && (
        <span className="mr-1 text-[10px] font-bold text-emerald-400">NEW</span>
      )}
      {prefix}{text}
    </span>
  )
}

interface Props {
  campaign: CampaignDto
}

export function NarrativeDriftPanel({ campaign }: Props) {
  const narratives = campaign.primary_narratives ?? []
  const hashtags = campaign.primary_hashtags ?? []

  if (narratives.length === 0 && hashtags.length === 0) {
    return (
      <section
        aria-label="Narrative drift"
        className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-5"
      >
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Narrative Drift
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
              d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.076-4.076a1.526 1.526 0 011.037-.443 48.282 48.282 0 005.68-.494c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
            />
          </svg>
          <p className="text-sm text-gray-500">No narratives or hashtags recorded</p>
          <p className="mt-1 text-xs text-gray-600">
            Narrative data will appear once the detection pipeline identifies campaign messaging
          </p>
        </div>
      </section>
    )
  }

  const segments = buildSegments(campaign)

  return (
    <section
      aria-label="Narrative drift"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-5 space-y-5"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Narrative Drift
        </h3>
        <div className="flex items-center gap-3 text-[10px] text-gray-500">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full border-2 border-emerald-400" />
            New
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full border-2 border-red-400" />
            Dropped
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-gray-500" />
            Active
          </span>
        </div>
      </div>

      <div className="space-y-0">
        {segments.map((seg, idx) => {
          const color = SEGMENT_COLORS[seg.segment]
          const isLast = idx === segments.length - 1

          return (
            <div key={seg.segment} className="relative flex gap-4">
              {/* Timeline rail */}
              <div className="flex flex-col items-center">
                <div
                  className="h-3 w-3 rounded-full border-2 border-gray-900 shrink-0"
                  style={{
                    backgroundColor: color,
                    boxShadow: `0 0 6px ${color}60`,
                  }}
                />
                {!isLast && (
                  <div className="w-0.5 flex-1 bg-gray-800" />
                )}
              </div>

              {/* Segment content */}
              <div className={`flex-1 pb-5 ${isLast ? 'pb-0' : ''}`}>
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-xs font-semibold" style={{ color }}>
                    {seg.label}
                  </span>
                  <span className="text-[10px] text-gray-600">
                    {seg.dateRange}
                  </span>
                </div>

                {/* Narratives */}
                {seg.narratives.length > 0 && (
                  <div className="mb-2">
                    <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-gray-600">
                      Narratives
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {seg.narratives.map((n, i) => (
                        <TagBadge key={i} text={n.text} status={n.status} />
                      ))}
                    </div>
                  </div>
                )}

                {/* Hashtags */}
                {seg.hashtags.length > 0 && (
                  <div>
                    <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-gray-600">
                      Hashtags
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {seg.hashtags.map((h, i) => (
                        <TagBadge key={i} text={h.text} status={h.status} prefix="#" />
                      ))}
                    </div>
                  </div>
                )}

                {seg.narratives.length === 0 && seg.hashtags.length === 0 && (
                  <p className="text-xs text-gray-600 italic">
                    No narrative data for this segment
                  </p>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
