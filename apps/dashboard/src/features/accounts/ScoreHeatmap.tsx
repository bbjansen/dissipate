'use client'

import { useRouter } from 'next/navigation'
import {
  ScatterChart,
  Scatter,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import type { Account } from './account.types'
import { truncateHash } from './account.types'

interface Props {
  accounts: Account[]
}

interface HeatmapDot {
  id: string
  pseudonym: string
  x: number
  y: number
  fill: string
}

function observationFill(count: number): string {
  if (count > 500) return '#ef4444'
  if (count > 200) return '#f97316'
  if (count > 50) return '#eab308'
  if (count > 10) return '#6b7280'
  return '#374151'
}

interface TooltipPayloadEntry {
  payload?: HeatmapDot
}

interface CustomTooltipProps {
  active?: boolean
  payload?: TooltipPayloadEntry[]
}

function HeatmapTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  if (!d) return null
  return (
    <div className="rounded bg-gray-800 px-3 py-2 text-xs shadow-lg">
      <p className="font-mono text-white">{d.pseudonym}</p>
      <p className="text-gray-400">Automation: {d.x.toFixed(2)}</p>
      <p className="text-gray-400">Coordination: {d.y.toFixed(2)}</p>
    </div>
  )
}

export function ScoreHeatmap({ accounts }: Props) {
  const router = useRouter()

  const data: HeatmapDot[] = accounts.map((a) => ({
    id: a.id,
    pseudonym: truncateHash(a.pseudonym ?? a.platform_author_id),
    x: a.automation_score ?? 0,
    y: a.coordination_score ?? 0,
    fill: observationFill(a.observation_count),
  }))

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
      <h3 className="mb-3 text-sm font-medium text-gray-300">Score Distribution</h3>
      <ResponsiveContainer width="100%" height={300}>
        <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
          <XAxis
            type="number"
            dataKey="x"
            domain={[0, 1]}
            name="Automation"
            tick={{ fill: '#9ca3af', fontSize: 11 }}
            label={{ value: 'Automation Score', position: 'bottom', fill: '#6b7280', fontSize: 11 }}
          />
          <YAxis
            type="number"
            dataKey="y"
            domain={[0, 1]}
            name="Coordination"
            tick={{ fill: '#9ca3af', fontSize: 11 }}
            label={{
              value: 'Coordination Score',
              angle: -90,
              position: 'insideLeft',
              fill: '#6b7280',
              fontSize: 11,
            }}
          />
          <Tooltip content={<HeatmapTooltip />} />
          <Scatter
            data={data}
            onClick={(dot: HeatmapDot) => {
              if (dot?.id) router.push(`/accounts/${dot.id}`)
            }}
            cursor="pointer"
          >
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.fill} />
            ))}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
      <div className="mt-2 flex items-center justify-center gap-3 text-xs text-gray-500">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-gray-700" /> Few obs
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-yellow-500" /> Medium
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-red-500" /> Many obs
        </span>
      </div>
    </div>
  )
}
