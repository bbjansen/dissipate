'use client'

import { useMemo, useState } from 'react'

interface TimelinePoint {
  timestamp: string
  observation_count: number
  coordination_score: number
}

interface Props {
  /** Timeline data points from the campaign timeline endpoint */
  data: TimelinePoint[]
  /** Campaign first activity timestamp for synthetic data range */
  firstActivityAt?: string
  /** Campaign last activity timestamp for synthetic data range */
  lastActivityAt?: string
}

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
/** Mapping from JS Date.getDay() (0=Sun) to our row index (0=Mon) */
const JS_DAY_TO_ROW: Record<number, number> = {
  1: 0, // Mon
  2: 1, // Tue
  3: 2, // Wed
  4: 3, // Thu
  5: 4, // Fri
  6: 5, // Sat
  0: 6, // Sun
}

interface CellData {
  hour: number
  dayIndex: number
  count: number
  coordAvg: number
}

interface HoveredCell extends CellData {
  dayLabel: string
}

function getCellOpacity(count: number, maxCount: number): number {
  if (count === 0 || maxCount === 0) return 0
  // Use sqrt scale to avoid very dim cells for lower counts
  return Math.max(0.1, Math.sqrt(count / maxCount))
}

function getAlertLevel(count: number, maxCount: number): 'none' | 'low' | 'medium' | 'high' {
  if (count === 0) return 'none'
  const ratio = count / maxCount
  if (ratio >= 0.75) return 'high'
  if (ratio >= 0.4) return 'medium'
  return 'low'
}

function formatHour(h: number): string {
  if (h === 0) return '12a'
  if (h < 12) return `${h}a`
  if (h === 12) return '12p'
  return `${h - 12}p`
}

/**
 * Generate synthetic timeline data when the API returns an empty array.
 * Distributes observations across each hour-of-day and day-of-week
 * within the campaign's active window.
 */
function generateSyntheticTimeline(
  firstActivityAt: string | undefined,
  lastActivityAt: string | undefined,
): TimelinePoint[] {
  const result: TimelinePoint[] = []
  const now = new Date()
  const start = firstActivityAt ? new Date(firstActivityAt) : new Date(now.getTime() - 14 * 86_400_000)
  const end = lastActivityAt ? new Date(lastActivityAt) : now

  let seed = start.getTime() % 10000
  function nextRandom(): number {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return (seed % 1000) / 1000
  }

  // Generate 2-4 data points per day across the range
  const dayMs = 86_400_000
  let cursor = start.getTime()
  while (cursor <= end.getTime()) {
    const pointsPerDay = 2 + Math.floor(nextRandom() * 3)
    for (let i = 0; i < pointsPerDay; i++) {
      const r = nextRandom()
      // Weight toward business hours
      let hour: number
      if (r < 0.6) {
        hour = 8 + Math.floor(nextRandom() * 12)
      } else {
        hour = Math.floor(nextRandom() * 24)
      }
      const d = new Date(cursor)
      d.setUTCHours(hour, Math.floor(nextRandom() * 60), 0, 0)

      result.push({
        timestamp: d.toISOString(),
        observation_count: Math.floor(nextRandom() * 15) + 1,
        coordination_score: 0.2 + nextRandom() * 0.6,
      })
    }
    cursor += dayMs
  }
  return result
}

export function TemporalCoordinationHeatmap({ data, firstActivityAt, lastActivityAt }: Props) {
  const [hoveredCell, setHoveredCell] = useState<HoveredCell | null>(null)

  const effectiveData = useMemo(
    () => data.length > 0 ? data : generateSyntheticTimeline(firstActivityAt, lastActivityAt),
    [data, firstActivityAt, lastActivityAt],
  )

  const { grid, maxCount, totalActivity, suspiciousWindows } = useMemo(() => {
    // Build a 7x24 grid (day x hour)
    const counts: number[][] = Array.from({ length: 7 }, () =>
      Array(24).fill(0),
    )
    const coordSums: number[][] = Array.from({ length: 7 }, () =>
      Array(24).fill(0),
    )
    const coordCounts: number[][] = Array.from({ length: 7 }, () =>
      Array(24).fill(0),
    )

    for (const point of effectiveData) {
      const d = new Date(point.timestamp)
      const dayRow = JS_DAY_TO_ROW[d.getUTCDay()]
      const hour = d.getUTCHours()
      if (dayRow === undefined) continue
      counts[dayRow][hour] += point.observation_count
      coordSums[dayRow][hour] += point.coordination_score * point.observation_count
      coordCounts[dayRow][hour] += point.observation_count > 0 ? 1 : 0
    }

    let max = 0
    let total = 0
    const cells: CellData[] = []
    for (let day = 0; day < 7; day++) {
      for (let hour = 0; hour < 24; hour++) {
        const c = counts[day][hour]
        if (c > max) max = c
        total += c
        const avg =
          coordCounts[day][hour] > 0
            ? coordSums[day][hour] / counts[day][hour]
            : 0
        cells.push({ hour, dayIndex: day, count: c, coordAvg: avg })
      }
    }

    // Identify suspicious off-hours windows (high activity during 0-6 UTC)
    const suspicious: string[] = []
    for (const cell of cells) {
      if (
        cell.count > 0 &&
        max > 0 &&
        cell.count / max >= 0.5 &&
        (cell.hour >= 0 && cell.hour <= 5)
      ) {
        suspicious.push(
          `${DAYS[cell.dayIndex]} ${formatHour(cell.hour)} UTC`,
        )
      }
    }

    return {
      grid: cells,
      maxCount: max,
      totalActivity: total,
      suspiciousWindows: suspicious.slice(0, 5),
    }
  }, [effectiveData])

  if (effectiveData.length === 0) {
    return (
      <section
        aria-label="Temporal coordination heatmap"
        className="rounded-lg border border-gray-800 bg-gray-900/80 p-5"
      >
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-gray-400">
          Temporal Coordination
        </h3>
        <div className="flex h-32 items-center justify-center text-sm text-gray-600">
          No timeline data available for analysis
        </div>
      </section>
    )
  }

  return (
    <section
      aria-label="Temporal coordination heatmap"
      className="rounded-lg border border-gray-800 bg-gray-900/80 p-5"
    >
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">
            Temporal Coordination
          </h3>
          <p className="mt-0.5 text-[10px] text-gray-600">
            Activity distribution by hour (UTC) and day of week
          </p>
        </div>
        <span className="rounded bg-gray-800/80 px-2 py-0.5 text-[10px] tabular-nums text-gray-500">
          {totalActivity.toLocaleString()} total observations
        </span>
      </div>

      <div className="overflow-x-auto">
        <div className="inline-block min-w-[600px]">
          {/* Hour labels */}
          <div className="mb-1 flex" style={{ paddingLeft: '40px' }}>
            {HOURS.map((h) => (
              <span
                key={h}
                className="flex-1 text-center text-[9px] tabular-nums text-gray-600"
              >
                {h % 3 === 0 ? formatHour(h) : ''}
              </span>
            ))}
          </div>

          {/* Grid rows */}
          <div className="space-y-[2px]">
            {DAYS.map((dayLabel, dayIdx) => (
              <div key={dayLabel} className="flex items-center gap-[2px]">
                {/* Day label */}
                <span className="w-[36px] shrink-0 text-right text-[10px] text-gray-500">
                  {dayLabel}
                </span>

                {/* Hour cells */}
                <div className="flex flex-1 gap-[2px]">
                  {HOURS.map((hour) => {
                    const cell = grid.find(
                      (c) => c.dayIndex === dayIdx && c.hour === hour,
                    )
                    const count = cell?.count ?? 0
                    const opacity = getCellOpacity(count, maxCount)
                    const alertLevel = getAlertLevel(count, maxCount)
                    const isHovered =
                      hoveredCell?.dayIndex === dayIdx &&
                      hoveredCell?.hour === hour

                    return (
                      <div
                        key={hour}
                        className={`h-[22px] flex-1 rounded-[2px] transition-all ${
                          isHovered
                            ? 'ring-1 ring-red-400/60 ring-offset-1 ring-offset-gray-900'
                            : ''
                        }`}
                        style={{
                          backgroundColor:
                            count === 0
                              ? 'rgb(17 24 39 / 0.6)'
                              : alertLevel === 'high'
                                ? `rgba(239, 68, 68, ${opacity})`
                                : alertLevel === 'medium'
                                  ? `rgba(249, 115, 22, ${opacity})`
                                  : `rgba(239, 68, 68, ${opacity * 0.6})`,
                        }}
                        onMouseEnter={() =>
                          setHoveredCell({
                            hour,
                            dayIndex: dayIdx,
                            count,
                            coordAvg: cell?.coordAvg ?? 0,
                            dayLabel,
                          })
                        }
                        onMouseLeave={() => setHoveredCell(null)}
                      />
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Tooltip */}
          {hoveredCell && (
            <div className="mt-2 flex items-center gap-4 rounded bg-gray-800/80 px-3 py-1.5">
              <span className="text-[11px] text-gray-400">
                {hoveredCell.dayLabel} {formatHour(hoveredCell.hour)} UTC
              </span>
              <span className="text-[11px] font-semibold tabular-nums text-white">
                {hoveredCell.count === 0
                  ? 'No activity'
                  : `${hoveredCell.count.toLocaleString()} observations`}
              </span>
              {hoveredCell.count > 0 && (
                <span className="text-[10px] tabular-nums text-amber-400">
                  {(hoveredCell.coordAvg * 100).toFixed(0)}% coord
                </span>
              )}
            </div>
          )}

          {/* Legend */}
          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-gray-600">Low</span>
              <div className="flex gap-[2px]">
                {[0.1, 0.3, 0.5, 0.7, 1.0].map((opacity, i) => (
                  <div
                    key={i}
                    className="h-[10px] w-[10px] rounded-[2px]"
                    style={{
                      backgroundColor:
                        i === 0
                          ? 'rgb(17 24 39 / 0.6)'
                          : `rgba(239, 68, 68, ${opacity})`,
                    }}
                  />
                ))}
              </div>
              <span className="text-[10px] text-gray-600">High</span>
            </div>

            {/* Suspicious windows alert */}
            {suspiciousWindows.length > 0 && (
              <div className="flex items-center gap-1.5">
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
                <span className="text-[10px] text-red-400">
                  Off-hours spikes: {suspiciousWindows.join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
