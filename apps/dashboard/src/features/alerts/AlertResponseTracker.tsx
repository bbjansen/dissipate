'use client'

import { useMemo } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { useAlerts, type Alert } from './hooks/useAlerts'

interface DayBucket {
  label: string
  avgMinutes: number
  count: number
}

function computeResponseTimes(alerts: Alert[]): {
  avgMinutes: number
  dailyBuckets: DayBucket[]
} {
  const acknowledged = alerts.filter(
    (a) => a.acknowledged_at && a.created_at,
  )

  if (acknowledged.length === 0) {
    return { avgMinutes: 0, dailyBuckets: [] }
  }

  // Overall average
  let totalMs = 0
  for (const a of acknowledged) {
    totalMs +=
      new Date(a.acknowledged_at!).getTime() -
      new Date(a.created_at).getTime()
  }
  const avgMinutes = totalMs / acknowledged.length / 60_000

  // Daily buckets for last 7 days
  const now = new Date()
  const bucketMap = new Map<string, { totalMs: number; count: number }>()

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000)
    const key = d.toISOString().slice(0, 10)
    bucketMap.set(key, { totalMs: 0, count: 0 })
  }

  for (const a of acknowledged) {
    const dayKey = new Date(a.created_at).toISOString().slice(0, 10)
    const bucket = bucketMap.get(dayKey)
    if (bucket) {
      bucket.totalMs +=
        new Date(a.acknowledged_at!).getTime() -
        new Date(a.created_at).getTime()
      bucket.count++
    }
  }

  const dailyBuckets: DayBucket[] = Array.from(bucketMap.entries()).map(
    ([key, { totalMs: ms, count }]) => ({
      label: new Date(key).toLocaleDateString('en-US', {
        weekday: 'short',
      }),
      avgMinutes: count > 0 ? Math.round(ms / count / 60_000) : 0,
      count,
    }),
  )

  return { avgMinutes, dailyBuckets }
}

function ResponseTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ value: number; payload: DayBucket }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  const bucket = payload[0].payload
  return (
    <div className="rounded-md border border-border bg-gray-800 px-3 py-2 shadow-xl text-xs">
      <p className="text-[10px] font-mono uppercase tracking-wider text-content-muted mb-1">
        {label}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-content-secondary">Avg response</span>
        <span className="font-mono font-bold text-cyan-400">
          {bucket.avgMinutes}m
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-content-secondary">Acknowledged</span>
        <span className="font-mono font-bold text-content">
          {bucket.count}
        </span>
      </div>
    </div>
  )
}

export function AlertResponseTracker() {
  const since = useMemo(
    () => new Date(Date.now() - 7 * 86_400_000).toISOString(),
    [],
  )
  const { data, isLoading, isError } = useAlerts({
    page: 1,
    limit: 1000,
    since,
  })

  const { avgMinutes, dailyBuckets } = useMemo(
    () => computeResponseTimes(data?.items ?? []),
    [data],
  )

  if (isLoading) {
    return (
      <div className="h-full w-full p-4">
        <div className="h-4 w-32 animate-pulse rounded bg-gray-800 mb-4" />
        <div className="h-36 animate-pulse rounded bg-gray-800/50" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="h-full w-full p-4">
        <p className="text-xs text-red-400 font-mono">
          OFFLINE -- Failed to load response data
        </p>
      </div>
    )
  }

  if (dailyBuckets.length === 0 || dailyBuckets.every((b) => b.count === 0)) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <div className="text-center">
          <svg
            className="mx-auto h-8 w-8 text-gray-700 mb-2"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className="text-xs text-content-muted">No response data yet</p>
        </div>
      </div>
    )
  }

  const formattedAvg =
    avgMinutes < 60
      ? `${Math.round(avgMinutes)}m`
      : `${Math.floor(avgMinutes / 60)}h ${Math.round(avgMinutes % 60)}m`

  return (
    <div className="h-full w-full p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-wider text-content-muted">
            Avg Response Time (7d)
          </p>
          <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-cyan-400">
            {formattedAvg}
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded bg-gray-800/60 px-2 py-1">
          <svg
            className="h-3 w-3 text-content-muted"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span className="text-[10px] text-content-muted">
            Creation to acknowledgment
          </span>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={140}>
        <BarChart
          data={dailyBuckets}
          margin={{ top: 4, right: 4, bottom: 0, left: -8 }}
        >
          <XAxis
            dataKey="label"
            tick={{ fill: '#6b7280', fontSize: 9 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fill: '#6b7280', fontSize: 9 }}
            tickLine={false}
            axisLine={false}
            width={30}
            allowDecimals={false}
            unit="m"
          />
          <Tooltip content={<ResponseTooltip />} />
          <Bar
            dataKey="avgMinutes"
            fill="#06b6d4"
            fillOpacity={0.7}
            radius={[3, 3, 0, 0]}
            barSize={24}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
