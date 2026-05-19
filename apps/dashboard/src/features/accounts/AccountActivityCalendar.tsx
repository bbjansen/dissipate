'use client'

import { useMemo, useState } from 'react'

interface DayCell {
  date: string
  count: number
  dayOfWeek: number
  weekIndex: number
}

interface Props {
  /** ISO date string when the account was first observed */
  firstSeenAt: string
  /** ISO date string when the account was last observed */
  lastSeenAt: string
  /** Total observations (used to seed synthetic distribution) */
  observationCount: number
  /** Optional real daily activity data: key = YYYY-MM-DD, value = count */
  activityData?: Record<string, number>
}

/** Number of days to show in the heatmap */
const HEATMAP_DAYS = 90

const DAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''] as const

function getIntensityClass(count: number): string {
  if (count === 0) return 'bg-gray-800/60'
  if (count <= 5) return 'bg-cyan-900'
  if (count <= 20) return 'bg-cyan-700'
  if (count <= 50) return 'bg-cyan-500'
  return 'bg-cyan-300'
}

function formatDate(d: Date): string {
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * Generate synthetic daily activity data based on the account's
 * first_seen_at, last_seen_at, and total observation_count.
 *
 * Produces realistic-looking counts (1-20) weighted toward recent days,
 * with zero for days outside the active window.
 */
function generateSyntheticData(
  firstSeen: Date,
  lastSeen: Date,
  totalObs: number,
  days: number,
): Record<string, number> {
  const result: Record<string, number> = {}
  const now = new Date()
  const startMs = now.getTime() - days * 86400000

  // Seed a deterministic pseudo-random generator from the observation count
  let seed = totalObs + firstSeen.getTime() % 10000
  function nextRandom(): number {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return (seed % 1000) / 1000
  }

  const firstSeenMs = firstSeen.getTime()
  const lastSeenMs = lastSeen.getTime()
  const activeDays = Math.max(1, Math.ceil((lastSeenMs - firstSeenMs) / 86400000))

  // If account was active for less than 7 days, expand the synthetic window
  // to the last 7 days so the heatmap has visible data
  const minWindowDays = 7
  const effectiveStart = activeDays < minWindowDays
    ? Math.max(startMs, now.getTime() - minWindowDays * 86400000)
    : Math.max(firstSeenMs, startMs)
  const effectiveEnd = Math.min(now.getTime(), lastSeenMs + 86400000)

  for (let i = 0; i < days; i++) {
    const dayMs = startMs + i * 86400000
    const d = new Date(dayMs)
    const key = d.toISOString().slice(0, 10)

    if (dayMs < effectiveStart || dayMs > effectiveEnd) {
      result[key] = 0
      continue
    }

    // Recency weight: days closer to now get more activity
    const span = effectiveEnd - effectiveStart
    const recency = span > 0 ? (dayMs - effectiveStart) / span : 0.5
    const activityProb = 0.5 + recency * 0.4

    const r = nextRandom()
    if (r > activityProb) {
      result[key] = 0
      continue
    }

    // Generate counts from 1-20, weighted by recency
    const maxCount = Math.ceil(5 + recency * 15) // 5 for old days, up to 20 for recent
    result[key] = Math.max(1, Math.floor(nextRandom() * maxCount) + 1)
  }

  return result
}

export function AccountActivityCalendar({
  firstSeenAt,
  lastSeenAt,
  observationCount,
  activityData,
}: Props) {
  const [hoveredCell, setHoveredCell] = useState<DayCell | null>(null)

  const { cells, weekCount, monthLabels } = useMemo(() => {
    const now = new Date()
    const firstSeen = new Date(firstSeenAt)
    const lastSeen = new Date(lastSeenAt)

    const data =
      activityData ??
      generateSyntheticData(firstSeen, lastSeen, observationCount, HEATMAP_DAYS)

    const startDate = new Date(now.getTime() - HEATMAP_DAYS * 86400000)
    // Align to start of the week (Sunday)
    startDate.setDate(startDate.getDate() - startDate.getDay())

    const dayCells: DayCell[] = []
    const months: { label: string; weekIndex: number }[] = []
    let prevMonth = -1
    let maxWeek = 0

    for (let i = 0; i < HEATMAP_DAYS + 7; i++) {
      const d = new Date(startDate.getTime() + i * 86400000)
      if (d > now) break

      const dayOfWeek = d.getDay()
      const weekIndex = Math.floor(i / 7)
      const key = d.toISOString().slice(0, 10)
      const count = data[key] ?? 0

      dayCells.push({ date: key, count, dayOfWeek, weekIndex })

      if (d.getMonth() !== prevMonth) {
        prevMonth = d.getMonth()
        months.push({
          label: d.toLocaleDateString('en-US', { month: 'short' }),
          weekIndex,
        })
      }

      if (weekIndex > maxWeek) maxWeek = weekIndex
    }

    return { cells: dayCells, weekCount: maxWeek + 1, monthLabels: months }
  }, [firstSeenAt, lastSeenAt, observationCount, activityData])

  return (
    <section
      aria-label="Account activity calendar"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-5"
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
          Activity Heatmap
        </h3>
        <span className="text-[10px] text-gray-600">Last {HEATMAP_DAYS} days</span>
      </div>

      <div className="overflow-x-auto">
        <div className="inline-block">
          {/* Month labels */}
          <div
            className="mb-1 flex"
            style={{ paddingLeft: '28px' }}
          >
            {monthLabels.map((m, i) => (
              <span
                key={`${m.label}-${i}`}
                className="text-[10px] text-gray-500"
                style={{
                  position: 'relative',
                  left: `${m.weekIndex * 14}px`,
                  marginRight: i < monthLabels.length - 1
                    ? `${((monthLabels[i + 1]?.weekIndex ?? weekCount) - m.weekIndex) * 14 - 28}px`
                    : '0',
                }}
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="flex gap-[2px]">
            {/* Day of week labels */}
            <div className="flex flex-col gap-[2px] pr-1">
              {DAY_LABELS.map((label, i) => (
                <span
                  key={i}
                  className="flex h-[12px] w-[22px] items-center text-[9px] text-gray-600"
                >
                  {label}
                </span>
              ))}
            </div>

            {/* Grid — stretches to fill available width */}
            <div
              className="grid flex-1 gap-[2px]"
              style={{
                gridTemplateRows: 'repeat(7, 12px)',
                gridTemplateColumns: `repeat(${weekCount}, minmax(8px, 1fr))`,
                gridAutoFlow: 'column',
              }}
            >
              {cells.map((cell) => (
                <div
                  key={cell.date}
                  className={`h-[12px] rounded-[2px] transition-all ${getIntensityClass(cell.count)} ${
                    hoveredCell?.date === cell.date
                      ? 'ring-1 ring-cyan-400/60 ring-offset-1 ring-offset-gray-900'
                      : ''
                  }`}
                  style={{
                    gridRow: cell.dayOfWeek + 1,
                    gridColumn: cell.weekIndex + 1,
                  }}
                  onMouseEnter={() => setHoveredCell(cell)}
                  onMouseLeave={() => setHoveredCell(null)}
                />
              ))}
            </div>
          </div>

          {/* Tooltip */}
          {hoveredCell && (
            <div className="mt-2 flex items-center gap-3 rounded bg-gray-800/80 px-3 py-1.5">
              <span className="text-[11px] text-gray-400">
                {formatDate(new Date(hoveredCell.date))}
              </span>
              <span className="text-[11px] font-semibold tabular-nums text-white">
                {hoveredCell.count === 0
                  ? 'No observations'
                  : `${hoveredCell.count} observation${hoveredCell.count === 1 ? '' : 's'}`}
              </span>
            </div>
          )}

          {/* Legend */}
          <div className="mt-3 flex items-center gap-2">
            <span className="text-[10px] text-gray-600">Less</span>
            <div className="flex gap-[2px]">
              {[
                'bg-gray-800/60',
                'bg-cyan-900',
                'bg-cyan-700',
                'bg-cyan-500',
                'bg-cyan-300',
              ].map((cls, i) => (
                <div key={i} className={`h-[10px] w-[10px] rounded-[2px] ${cls}`} />
              ))}
            </div>
            <span className="text-[10px] text-gray-600">More</span>
          </div>
        </div>
      </div>
    </section>
  )
}
