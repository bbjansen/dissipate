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
  ReferenceLine,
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

  const { avgThroughput, nonZeroCount, maxValue } = useMemo(() => {
    if (chartData.length === 0) return { avgThroughput: 0, nonZeroCount: 0, maxValue: 0 }
    const nonZero = chartData.filter(d => d.obs_count > 0)
    const total = chartData.reduce((s, d) => s + d.obs_count, 0)
    const max = Math.max(...chartData.map(d => d.obs_count))
    return {
      avgThroughput: chartData.length > 0 ? Math.round(total / chartData.length) : 0,
      nonZeroCount: nonZero.length,
      maxValue: max,
    }
  }, [chartData])

  const limitedData = chartData.length > 0 && nonZeroCount < 5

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
      {limitedData && (
        <div className="mb-2 flex items-center gap-1.5 rounded-md bg-amber-500/10 px-2.5 py-1.5 border border-amber-500/20">
          <svg className="h-3.5 w-3.5 text-amber-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
          </svg>
          <span className="text-[10px] font-mono text-amber-400 uppercase tracking-wider">
            Limited data &mdash; {nonZeroCount} of {chartData.length} data points have activity
          </span>
        </div>
      )}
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
            domain={[0, () => {
              const padded = Math.ceil(maxValue * 1.1)
              if (padded <= 100) return 100
              const magnitude = Math.pow(10, Math.floor(Math.log10(padded)))
              return Math.ceil(padded / magnitude) * magnitude
            }]}
            allowDataOverflow={false}
          />
          <Tooltip content={<CustomTooltip />} />
          {avgThroughput > 0 && (
            <ReferenceLine
              y={avgThroughput}
              stroke="#4b5563"
              strokeDasharray="4 4"
              strokeWidth={1}
              label={{
                value: `avg ${formatYAxis(avgThroughput)}`,
                position: 'right',
                fill: '#6b7280',
                fontSize: 9,
                fontFamily: 'monospace',
              }}
            />
          )}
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
