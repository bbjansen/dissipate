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
import { useThroughput } from './hooks/useStats'

function formatAxisTick(value: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (isNaN(date.getTime())) return value
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}

function formatYAxis(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`
  return String(value)
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ value: number }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  const date = new Date(label ?? '')
  const timeStr = isNaN(date.getTime())
    ? label
    : date.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
  return (
    <div className="rounded-md border border-gray-700/60 bg-gray-900/95 px-3 py-2 shadow-xl backdrop-blur-sm">
      <p className="text-[10px] font-mono text-gray-500 uppercase tracking-wider">
        {timeStr}
      </p>
      <p className="mt-0.5 text-sm font-mono font-bold text-cyan-400">
        {payload[0].value.toLocaleString()} obs
      </p>
    </div>
  )
}

export function ThroughputSparkline() {
  const { data, isLoading, isError } = useThroughput()

  // Normalize: cast obs_count to number, sort chronologically
  const chartData = useMemo(() => {
    if (!data || data.length === 0) return []
    return data
      .map((d) => ({
        bucket: d.bucket,
        obs_count: typeof d.obs_count === 'string' ? parseInt(d.obs_count, 10) || 0 : d.obs_count ?? 0,
      }))
      .sort((a, b) => new Date(a.bucket).getTime() - new Date(b.bucket).getTime())
  }, [data])

  const latestCount = chartData.length > 0 ? chartData[chartData.length - 1].obs_count : 0

  const panelHeader = (
    <div className="mb-4 flex items-center justify-between">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Observation Throughput
        </h2>
        <p className="mt-0.5 text-[10px] text-gray-600 font-mono">
          Events per hour &mdash; 24h window
        </p>
      </div>
      {chartData.length > 0 && (
        <div className="text-right">
          <p className="font-mono text-lg font-bold text-cyan-400">
            {latestCount.toLocaleString()}
          </p>
          <p className="text-[10px] text-gray-600 font-mono">latest hour</p>
        </div>
      )}
    </div>
  )

  if (isLoading) {
    return (
      <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
        {panelHeader}
        <div className="h-52 animate-pulse rounded bg-gray-800/50" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
        {panelHeader}
        <p className="text-xs text-red-400 font-mono">OFFLINE -- Failed to load throughput data</p>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
      {panelHeader}
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart
          data={chartData}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <defs>
            <linearGradient id="throughputGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.3} />
              <stop offset="50%" stopColor="#06b6d4" stopOpacity={0.08} />
              <stop offset="100%" stopColor="#06b6d4" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#1f2937"
            vertical={false}
          />
          <XAxis
            dataKey="bucket"
            tick={{ fill: '#4b5563', fontSize: 10, fontFamily: 'monospace' }}
            tickFormatter={formatAxisTick}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: '#4b5563', fontSize: 10, fontFamily: 'monospace' }}
            tickFormatter={formatYAxis}
            tickLine={false}
            axisLine={false}
            width={52}
            domain={[0, (dataMax: number) => {
              if (dataMax <= 100) return 100
              const magnitude = Math.pow(10, Math.floor(Math.log10(dataMax)))
              return Math.ceil(dataMax / magnitude) * magnitude
            }]}
            allowDataOverflow={false}
          />
          <Tooltip content={<CustomTooltip />} />
          <Area
            type="monotone"
            dataKey="obs_count"
            stroke="#06b6d4"
            strokeWidth={2}
            fill="url(#throughputGrad)"
            dot={false}
            activeDot={{
              r: 4,
              fill: '#06b6d4',
              stroke: '#083344',
              strokeWidth: 2,
            }}
            animationBegin={100}
            animationDuration={1200}
            animationEasing="ease-out"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
