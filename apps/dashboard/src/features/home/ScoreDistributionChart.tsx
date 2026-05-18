'use client'

import { useRouter } from 'next/navigation'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
  LabelList,
} from 'recharts'
import { useScoreDistribution } from './hooks/useStats'

function getThreatColor(bucket: number): string {
  if (bucket >= 80) return '#ef4444'
  if (bucket >= 60) return '#f97316'
  if (bucket >= 40) return '#f59e0b'
  if (bucket >= 20) return '#3b82f6'
  return '#06b6d4'
}

function getThreatLabel(bucket: number): string {
  if (bucket >= 80) return 'Critical'
  if (bucket >= 60) return 'High'
  if (bucket >= 40) return 'Medium'
  if (bucket >= 20) return 'Low'
  return 'Minimal'
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ value: number }>
  label?: number
}) {
  if (!active || !payload?.length || label == null) return null
  return (
    <div className="rounded-md border border-gray-700/60 bg-gray-900/95 px-3 py-2 shadow-xl backdrop-blur-sm">
      <p className="text-[10px] font-mono uppercase tracking-wider text-gray-500">
        Score Range {label}&ndash;{label + 10}
      </p>
      <p className="mt-0.5 text-sm font-bold font-mono" style={{ color: getThreatColor(label) }}>
        {payload[0].value.toLocaleString()} accounts
      </p>
      <p className="text-[10px] text-gray-500">
        Threat: {getThreatLabel(label)}
      </p>
    </div>
  )
}

function BarLabel(props: { x?: number; y?: number; width?: number; value?: number }) {
  const { x = 0, y = 0, width = 0, value } = props
  if (!value || value === 0) return null
  return (
    <text
      x={x + width / 2}
      y={y - 6}
      fill="#9ca3af"
      fontSize={9}
      fontFamily="monospace"
      textAnchor="middle"
    >
      {value}
    </text>
  )
}

export function ScoreDistributionChart() {
  const { data, isLoading, isError } = useScoreDistribution()
  const router = useRouter()

  function handleBarClick(bucket: number) {
    const minScore = bucket / 100
    const maxScore = (bucket + 10) / 100
    router.push(`/accounts?min_automation=${minScore}&max_automation=${maxScore}`)
  }

  const panelHeader = (
    <div className="mb-4 flex items-center justify-between">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Automation Score Distribution
        </h2>
        <p className="mt-0.5 text-[10px] text-gray-600 font-mono">
          Account scoring histogram &mdash; click a bar to filter
        </p>
      </div>
      <div className="flex items-center gap-3">
        {[
          { color: '#06b6d4', label: 'Minimal' },
          { color: '#f59e0b', label: 'Medium' },
          { color: '#ef4444', label: 'Critical' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1">
            <span
              className="inline-block h-2 w-2 rounded-sm"
              style={{ backgroundColor: color }}
            />
            <span className="text-[10px] text-gray-500">{label}</span>
          </div>
        ))}
      </div>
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
        <p className="text-xs text-red-400 font-mono">OFFLINE -- Failed to load score distribution</p>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
      {panelHeader}
      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={data ?? []}
          margin={{ top: 20, right: 4, bottom: 0, left: -8 }}
        >
          <defs>
            {(data ?? []).map((entry, i) => {
              const baseColor = getThreatColor(entry.bucket)
              return (
                <linearGradient
                  key={`grad-${i}`}
                  id={`bar-gradient-${i}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={baseColor} stopOpacity={1} />
                  <stop offset="100%" stopColor={baseColor} stopOpacity={0.4} />
                </linearGradient>
              )
            })}
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#1f2937"
            vertical={false}
          />
          <XAxis
            dataKey="bucket"
            tick={{ fill: '#4b5563', fontSize: 10, fontFamily: 'monospace' }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => `${v}`}
          />
          <YAxis
            tick={{ fill: '#4b5563', fontSize: 10, fontFamily: 'monospace' }}
            tickLine={false}
            axisLine={false}
            width={42}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Bar
            dataKey="count"
            radius={[3, 3, 0, 0]}
            maxBarSize={32}
            animationBegin={200}
            animationDuration={1000}
            animationEasing="ease-out"
            className="cursor-pointer"
            onClick={(_data: { bucket: number }) => {
              if (_data?.bucket != null) handleBarClick(_data.bucket)
            }}
          >
            {(data ?? []).map((_entry, i) => (
              <Cell
                key={`cell-${i}`}
                fill={`url(#bar-gradient-${i})`}
              />
            ))}
            <LabelList content={<BarLabel />} dataKey="count" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
