'use client'

import { useRouter } from 'next/navigation'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import type { CoOccurrence } from './hooks/useEntities'
import { ENTITY_TYPE_COLORS } from './EntityGraph'

function entityColor(type: string | null | undefined): string {
  if (!type) return '#6b7280'
  return ENTITY_TYPE_COLORS[type] ?? '#6b7280'
}

function formatTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Unknown'
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function truncateLabel(label: string | null | undefined, maxLen = 22): string {
  if (!label) return '--'
  if (label.length <= maxLen) return label
  return label.slice(0, maxLen - 1) + '\u2026'
}

interface ClickableTickProps {
  x: number
  y: number
  payload: { value: string; index: number }
  chartData: ChartDatum[]
  onClickEntity: (id: string) => void
}

function ClickableYTick({ x, y, payload, chartData, onClickEntity }: ClickableTickProps) {
  const entry = chartData[payload.index]
  if (!entry) return null

  return (
    <g>
      <text
        x={x}
        y={y}
        dy={4}
        textAnchor="end"
        fill="#d1d5db"
        fontSize={11}
        fontFamily="JetBrains Mono, Menlo, monospace"
        style={{ cursor: 'pointer' }}
        onClick={() => onClickEntity(entry.id)}
        onMouseEnter={(e) => {
          ;(e.target as SVGTextElement).setAttribute('fill', entry.color)
          ;(e.target as SVGTextElement).style.textDecoration = 'underline'
        }}
        onMouseLeave={(e) => {
          ;(e.target as SVGTextElement).setAttribute('fill', '#d1d5db')
          ;(e.target as SVGTextElement).style.textDecoration = 'none'
        }}
      >
        {payload.value}
      </text>
    </g>
  )
}

interface Props {
  coOccurrences: CoOccurrence[]
}

interface ChartDatum {
  id: string
  name: string
  fullName: string
  count: number
  type: string
  color: string
}

export function EntityMentionChart({ coOccurrences }: Props) {
  const router = useRouter()
  const sorted = [...coOccurrences]
    .sort((a, b) => b.co_occurrence_count - a.co_occurrence_count)
    .slice(0, 15)

  const chartData: ChartDatum[] = sorted.map((c) => ({
    id: c.entity_id,
    name: truncateLabel(c.name ?? c.entity_name),
    fullName: c.name ?? c.entity_name ?? '--',
    count: c.co_occurrence_count,
    type: c.entity_type ?? 'unknown',
    color: entityColor(c.entity_type),
  }))

  if (chartData.length === 0) {
    return (
      <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-5">
        <div className="mb-3 flex items-center gap-2">
          <svg className="h-4 w-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <h2 className="text-sm font-semibold text-gray-200">Mention Distribution</h2>
        </div>
        <div className="flex h-48 items-center justify-center text-sm text-gray-600">
          No co-occurrence data available
        </div>
      </div>
    )
  }

  const barHeight = 28
  const chartHeight = Math.max(200, chartData.length * barHeight + 40)

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800/60 px-5 py-3">
        <div className="flex items-center gap-2">
          <svg className="h-4 w-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <h2 className="text-sm font-semibold text-gray-200">Mention Distribution</h2>
          <span className="ml-auto rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-mono text-gray-400">
            top {chartData.length}
          </span>
        </div>
      </div>
      <div className="px-2 py-4" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 0, right: 40, bottom: 0, left: 10 }}
          >
            <XAxis
              type="number"
              tick={{ fill: '#6b7280', fontSize: 10 }}
              axisLine={{ stroke: '#374151' }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={140}
              tick={(props: any) => (
                <ClickableYTick
                  {...props}
                  chartData={chartData}
                  onClickEntity={(id) => router.push(`/entities/${encodeURIComponent(id)}`)}
                />
              )}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.03)' }}
              contentStyle={{
                backgroundColor: '#111827',
                border: '1px solid #374151',
                borderRadius: 8,
                fontSize: 12,
                color: '#e5e7eb',
              }}
              formatter={(value: number, _name: string, props: any) => {
                const entry = props.payload as ChartDatum
                return [
                  `${value.toLocaleString()} co-occurrences`,
                  `${entry.fullName} (${formatTypeLabel(entry.type)})`,
                ]
              }}
              labelFormatter={() => ''}
            />
            <Bar
              dataKey="count"
              radius={[0, 4, 4, 0]}
              barSize={20}
              cursor="pointer"
              onClick={(data: any) => {
                const entry = (data?.payload ?? data) as ChartDatum | undefined
                if (entry?.id) {
                  router.push(`/entities/${encodeURIComponent(entry.id)}`)
                }
              }}
            >
              {chartData.map((entry, idx) => (
                <Cell key={idx} fill={entry.color} fillOpacity={0.85} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
