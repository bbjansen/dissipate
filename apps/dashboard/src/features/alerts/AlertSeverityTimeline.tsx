'use client'

import { useMemo } from 'react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'
import { useAlerts, type Alert } from './hooks/useAlerts'

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#eab308',
  low: '#22c55e',
}

const SEVERITY_ORDER = ['low', 'medium', 'high', 'critical'] as const

interface HourBucket {
  hour: string
  label: string
  critical: number
  high: number
  medium: number
  low: number
}

function buildTimeline(alerts: Alert[]): HourBucket[] {
  const now = new Date()
  const buckets: HourBucket[] = []

  for (let i = 23; i >= 0; i--) {
    const bucketTime = new Date(now.getTime() - i * 3_600_000)
    const hourKey = bucketTime.toISOString().slice(0, 13)
    const label = bucketTime.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    buckets.push({
      hour: hourKey,
      label,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    })
  }

  for (const alert of alerts) {
    const created = new Date(alert.created_at)
    const hourKey = created.toISOString().slice(0, 13)
    const bucket = buckets.find((b) => b.hour === hourKey)
    if (bucket && alert.severity in bucket) {
      const sev = alert.severity as keyof Pick<HourBucket, 'critical' | 'high' | 'medium' | 'low'>
      bucket[sev]++
    }
  }

  return buckets
}

function TimelineTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  const total = payload.reduce((sum, p) => sum + p.value, 0)
  return (
    <div className="rounded-md border border-gray-700/60 bg-gray-900/95 px-3 py-2 shadow-xl backdrop-blur-sm">
      <p className="text-[10px] font-mono uppercase tracking-wider text-gray-500 mb-1">
        {label}
      </p>
      {payload
        .slice()
        .reverse()
        .map((p) => (
          <div key={p.name} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2 rounded-sm"
                style={{ backgroundColor: p.color }}
              />
              <span className="text-[10px] text-gray-400 capitalize">
                {p.name}
              </span>
            </div>
            <span
              className="text-xs font-bold font-mono"
              style={{ color: p.color }}
            >
              {p.value}
            </span>
          </div>
        ))}
      <div className="mt-1 border-t border-gray-700/40 pt-1 flex items-center justify-between">
        <span className="text-[10px] text-gray-500">Total</span>
        <span className="text-xs font-bold font-mono text-gray-300">
          {total}
        </span>
      </div>
    </div>
  )
}

export function AlertSeverityTimeline() {
  const since = useMemo(
    () => new Date(Date.now() - 86_400_000).toISOString(),
    [],
  )
  const { data, isLoading, isError } = useAlerts({
    page: 1,
    limit: 1000,
    since,
  })

  const timeline = useMemo(
    () => buildTimeline(data?.data ?? []),
    [data],
  )

  const panelHeader = (
    <div className="mb-4 flex items-center justify-between">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Alert Severity Timeline
        </h2>
        <p className="mt-0.5 text-[10px] text-gray-600 font-mono">
          Alert volume by severity over the past 24 hours
        </p>
      </div>
      <div className="flex items-center gap-3">
        {SEVERITY_ORDER.slice()
          .reverse()
          .map((sev) => (
            <div key={sev} className="flex items-center gap-1">
              <span
                className="inline-block h-2 w-2 rounded-sm"
                style={{ backgroundColor: SEVERITY_COLORS[sev] }}
              />
              <span className="text-[10px] text-gray-500 capitalize">
                {sev}
              </span>
            </div>
          ))}
      </div>
    </div>
  )

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
        {panelHeader}
        <div className="h-48 animate-pulse rounded bg-gray-800/50" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
        {panelHeader}
        <p className="text-xs text-red-400 font-mono">
          OFFLINE -- Failed to load severity timeline
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-4">
      {panelHeader}
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart
          data={timeline}
          margin={{ top: 4, right: 4, bottom: 0, left: -8 }}
        >
          <defs>
            {SEVERITY_ORDER.map((sev) => (
              <linearGradient
                key={sev}
                id={`area-${sev}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={SEVERITY_COLORS[sev]}
                  stopOpacity={0.4}
                />
                <stop
                  offset="100%"
                  stopColor={SEVERITY_COLORS[sev]}
                  stopOpacity={0.05}
                />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#1f2937"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{ fill: '#4b5563', fontSize: 9, fontFamily: 'monospace' }}
            tickLine={false}
            axisLine={false}
            interval={3}
          />
          <YAxis
            tick={{ fill: '#4b5563', fontSize: 9, fontFamily: 'monospace' }}
            tickLine={false}
            axisLine={false}
            width={30}
            allowDecimals={false}
          />
          <Tooltip content={<TimelineTooltip />} />
          {SEVERITY_ORDER.map((sev) => (
            <Area
              key={sev}
              type="monotone"
              dataKey={sev}
              stackId="severity"
              stroke={SEVERITY_COLORS[sev]}
              strokeWidth={1.5}
              fill={`url(#area-${sev})`}
              animationDuration={600}
              animationEasing="ease-out"
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
