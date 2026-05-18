'use client'

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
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
    <div className="rounded bg-gray-800 px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 text-gray-400">{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name}: {p.value.toFixed(3)}
        </p>
      ))}
    </div>
  )
}

export function ScoreHistoryChart({ accountId }: Props) {
  const { data: snapshots, isLoading, isError, refetch } = useAccountScoreHistory(accountId)

  if (isLoading) {
    return (
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
        <LoadingSkeleton count={1} className="h-64" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-4 text-center">
        <p className="text-sm text-red-400">Failed to load score history.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded bg-gray-700 px-3 py-1 text-sm text-gray-300 hover:bg-gray-600"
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
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
      <h3 className="mb-3 text-sm font-medium text-gray-300">Score History</h3>
      {chartData.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">No score history available.</p>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="date" tick={{ fill: '#9ca3af', fontSize: 11 }} />
            <YAxis domain={[0, 1]} tick={{ fill: '#9ca3af', fontSize: 11 }} />
            <Tooltip content={<ChartTooltip />} />
            <Legend
              wrapperStyle={{ fontSize: 12, color: '#9ca3af' }}
            />
            <Line
              type="monotone"
              dataKey="automation_score"
              stroke="#ef4444"
              strokeWidth={2}
              dot={false}
              name="Automation"
            />
            <Line
              type="monotone"
              dataKey="coordination_score"
              stroke="#3b82f6"
              strokeWidth={2}
              dot={false}
              name="Coordination"
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}
