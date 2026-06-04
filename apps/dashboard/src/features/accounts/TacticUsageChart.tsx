'use client'

import { useMemo } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  ResponsiveContainer,
} from 'recharts'
import { useAccountObservations } from './hooks/useAccounts'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

interface Props {
  accountId: string
}

interface TacticEntry {
  tactic: string
  label: string
  count: number
  color: string
}

interface TooltipPayloadEntry {
  payload: TacticEntry
  value: number
}

interface CustomTooltipProps {
  active?: boolean
  payload?: TooltipPayloadEntry[]
}

function formatLabel(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function getBarColor(index: number, total: number): string {
  const startH = 35
  const endH = 25
  const startS = 92
  const endS = 84
  const startL = 55
  const endL = 45
  const t = total > 1 ? index / (total - 1) : 0
  const h = startH + (endH - startH) * t
  const s = startS + (endS - startS) * t
  const l = startL + (endL - startL) * t
  return `hsl(${h}, ${s}%, ${l}%)`
}

function ChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  const entry = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-gray-800 px-4 py-3 text-xs shadow-xl">
      <p className="mb-1 text-xs font-semibold text-content-secondary">{entry.label}</p>
      <p className="font-mono tabular-nums text-xs font-semibold text-content">
        {entry.count} occurrences
      </p>
    </div>
  )
}

export function TacticUsageChart({ accountId }: Props) {
  const { data, isLoading, isError, refetch } = useAccountObservations(accountId)

  const bars = useMemo<TacticEntry[]>(() => {
    const observations = data?.items ?? []
    const counts: Record<string, number> = {}

    for (const obs of observations) {
      const tactics = (obs.manipulation_tactics ?? []).filter((t) => t !== 'none')
      for (const tactic of tactics) {
        counts[tactic] = (counts[tactic] ?? 0) + 1
      }
    }

    const sorted = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)

    return sorted.map(([tactic, count], idx) => ({
      tactic,
      label: formatLabel(tactic),
      count,
      color: getBarColor(idx, sorted.length),
    }))
  }, [data])

  if (isLoading) {
    return <LoadingSkeleton count={1} className="h-44" />
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load tactic data.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    )
  }

  if (bars.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-content-muted">
        No manipulation tactics detected for this account.
      </p>
    )
  }

  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
        Tactic Usage
      </h3>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart
          data={bars}
          layout="vertical"
          margin={{ top: 0, right: 10, bottom: 0, left: 0 }}
        >
          <XAxis
            type="number"
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickLine={false}
            axisLine={{ stroke: '#374151' }}
            allowDecimals={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickLine={false}
            axisLine={{ stroke: '#374151' }}
            width={110}
          />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ fill: 'rgba(255,255,255,0.03)' }}
          />
          <Bar dataKey="count" radius={[0, 3, 3, 0]} maxBarSize={16} isAnimationActive={false}>
            {bars.map((entry, idx) => (
              <Cell key={idx} fill={entry.color} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
