'use client'

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from 'recharts'
import { useAccountObservations } from './hooks/useAccounts'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

interface Props {
  accountId: string
}

interface HourBucket {
  hour: number
  label: string
  count: number
  isOffHours: boolean
}

interface TooltipPayloadEntry {
  payload: HourBucket
  value: number
}

interface CustomTooltipProps {
  active?: boolean
  payload?: TooltipPayloadEntry[]
}

function ChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  const bucket = payload[0].payload
  return (
    <div className="rounded-lg border border-gray-700 bg-gray-900/95 px-4 py-3 shadow-xl backdrop-blur">
      <p className="mb-1 text-xs font-semibold text-gray-400">{bucket.label} UTC</p>
      <p className="font-mono text-sm font-semibold text-white">{bucket.count} observations</p>
      {bucket.isOffHours && (
        <p className="mt-1 text-[10px] text-amber-400">Off-hours activity</p>
      )}
    </div>
  )
}

function buildHourlyDistribution(timestamps: string[]): HourBucket[] {
  const counts = new Array(24).fill(0)

  for (const ts of timestamps) {
    const date = new Date(ts)
    if (!isNaN(date.getTime())) {
      counts[date.getUTCHours()]++
    }
  }

  return counts.map((count, hour) => ({
    hour,
    label: `${hour.toString().padStart(2, '0')}:00`,
    count,
    isOffHours: hour >= 0 && hour <= 5,
  }))
}

function detectPatternFlags(buckets: HourBucket[]): string[] {
  const flags: string[] = []
  const totalCount = buckets.reduce((sum, b) => sum + b.count, 0)
  if (totalCount === 0) return flags

  const offHoursCount = buckets.filter((b) => b.isOffHours).reduce((sum, b) => sum + b.count, 0)
  const offHoursRatio = offHoursCount / totalCount

  if (offHoursRatio > 0.5) {
    flags.push('Majority of posts during off-hours (00:00-05:00 UTC)')
  } else if (offHoursRatio > 0.3) {
    flags.push('Significant off-hours posting activity')
  }

  const nonZero = buckets.filter((b) => b.count > 0)
  if (nonZero.length === 24 && totalCount >= 24) {
    flags.push('Posts in every hour of the day')
  }

  const max = Math.max(...buckets.map((b) => b.count))
  const mean = totalCount / 24
  if (max > mean * 5 && totalCount > 10) {
    const peakHour = buckets.find((b) => b.count === max)
    flags.push(`Concentrated posting spike at ${peakHour?.label ?? 'unknown'} UTC`)
  }

  const stdDev = Math.sqrt(buckets.reduce((sum, b) => sum + Math.pow(b.count - mean, 2), 0) / 24)
  const cv = mean > 0 ? stdDev / mean : 0
  if (cv < 0.3 && totalCount >= 24) {
    flags.push('Uniform posting distribution (potential automation)')
  }

  return flags
}

const BAR_COLOR_NORMAL = '#22c55e'
const BAR_COLOR_OFF_HOURS = '#f59e0b'
const BAR_COLOR_OFF_HOURS_HIGH = '#ef4444'

function getBarColor(bucket: HourBucket, maxCount: number): string {
  if (!bucket.isOffHours) return BAR_COLOR_NORMAL
  if (bucket.count > maxCount * 0.5) return BAR_COLOR_OFF_HOURS_HIGH
  return BAR_COLOR_OFF_HOURS
}

export function PostingPatternChart({ accountId }: Props) {
  const { data, isLoading, isError, refetch } = useAccountObservations(accountId)

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5">
        <LoadingSkeleton count={1} className="h-64" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5 text-center">
        <p className="text-sm text-red-400">Failed to load posting data.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    )
  }

  const observations = data?.data ?? []
  const timestamps = observations.map((o) => o.observed_at)
  const buckets = buildHourlyDistribution(timestamps)
  const maxCount = Math.max(...buckets.map((b) => b.count), 1)
  const patternFlags = detectPatternFlags(buckets)

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5">
      <div className="mb-4 flex items-center gap-2">
        <svg className="h-4 w-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">Posting Pattern</h3>
        <span className="text-[10px] text-gray-600">Hour of day (UTC)</span>
      </div>

      {observations.length === 0 ? (
        <p className="py-12 text-center text-sm text-gray-600">No observation data for pattern analysis.</p>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={buckets} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#6b7280', fontSize: 9 }}
                tickLine={false}
                axisLine={{ stroke: '#374151' }}
                interval={2}
              />
              <YAxis
                tick={{ fill: '#6b7280', fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: '#374151' }}
                allowDecimals={false}
              />
              <ReferenceLine x="00:00" stroke="#374151" strokeDasharray="4 4" />
              <ReferenceLine x="06:00" stroke="#374151" strokeDasharray="4 4" />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={20}>
                {buckets.map((bucket, idx) => (
                  <Cell key={idx} fill={getBarColor(bucket, maxCount)} fillOpacity={0.8} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>

          {/* Legend */}
          <div className="mt-3 flex items-center gap-4 text-[10px] text-gray-500">
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-sm" style={{ backgroundColor: BAR_COLOR_NORMAL }} />
              Normal hours
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-sm" style={{ backgroundColor: BAR_COLOR_OFF_HOURS }} />
              Off-hours (00-05 UTC)
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-sm" style={{ backgroundColor: BAR_COLOR_OFF_HOURS_HIGH }} />
              High off-hours
            </span>
          </div>

          {/* Pattern flags */}
          {patternFlags.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-gray-800 pt-3">
              <h4 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">Pattern Analysis</h4>
              {patternFlags.map((flag, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs">
                  <svg className="h-3 w-3 flex-shrink-0 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <span className="text-amber-300">{flag}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
