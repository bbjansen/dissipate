'use client'

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceLine,
} from 'recharts'
import { useAccountScoreHistory } from './hooks/useAccounts'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

interface Props {
  accountId: string
}

interface ChartPoint {
  date: string
  automation_score: number
  coordination_score: number
}

interface TooltipPayloadEntry {
  name: string
  value: number
  color: string
}

interface CustomTooltipProps {
  active?: boolean
  label?: string
  payload?: TooltipPayloadEntry[]
}

function ChartTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-gray-700 bg-gray-900/95 px-4 py-3 shadow-xl backdrop-blur">
      <p className="mb-2 text-xs font-semibold text-gray-400">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="text-gray-400">{p.name}</span>
          </span>
          <span className="font-mono font-semibold" style={{ color: p.color }}>
            {p.value.toFixed(3)}
          </span>
        </div>
      ))}
    </div>
  )
}

export function ScoreHistoryChart({ accountId }: Props) {
  const { data: snapshots, isLoading, isError, refetch } = useAccountScoreHistory(accountId)

  if (isLoading) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5">
        <LoadingSkeleton count={1} className="h-72" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5 text-center">
        <p className="text-sm text-red-400">Failed to load score history.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-1 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    )
  }

  const chartData: ChartPoint[] = (snapshots ?? []).map((s) => ({
    date: new Date(s.computed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    automation_score: s.automation_score,
    coordination_score: s.coordination_score,
  }))

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/80 p-5">
      <div className="mb-4 flex items-center gap-2">
        <div className="h-1 w-3 rounded-full bg-cyan-500" />
        <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">Score History</h3>
      </div>
      {chartData.length === 0 ? (
        <p className="py-12 text-center text-sm text-gray-600">No score history available.</p>
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
            <defs>
              <linearGradient id="automationGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#ef4444" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="coordinationGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
            <XAxis
              dataKey="date"
              tick={{ fill: '#6b7280', fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: '#374151' }}
            />
            <YAxis
              domain={[0, 1]}
              ticks={[0, 0.25, 0.5, 0.75, 1]}
              tick={{ fill: '#6b7280', fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: '#374151' }}
            />
            <ReferenceLine y={0.5} stroke="#374151" strokeDasharray="6 4" />
            <Tooltip content={<ChartTooltip />} />
            <Legend
              wrapperStyle={{ fontSize: 11, paddingTop: '8px' }}
              iconType="circle"
              iconSize={8}
              formatter={(value: string) => <span className="text-gray-400">{value}</span>}
            />
            <Area
              type="monotone"
              dataKey="automation_score"
              stroke="#ef4444"
              strokeWidth={2}
              fill="url(#automationGradient)"
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#ef4444', fill: '#111827' }}
              name="Automation"
            />
            <Area
              type="monotone"
              dataKey="coordination_score"
              stroke="#06b6d4"
              strokeWidth={2}
              fill="url(#coordinationGradient)"
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#06b6d4', fill: '#111827' }}
              name="Coordination"
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}
