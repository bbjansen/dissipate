'use client'

import { useMemo } from 'react'
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import type { EntityAccount } from './hooks/useEntities'

const PLATFORM_COLORS: Record<string, string> = {
  twitter: '#38bdf8',
  x: '#38bdf8',
  facebook: '#3b82f6',
  instagram: '#f472b6',
  reddit: '#f97316',
  telegram: '#38bdf8',
  tiktok: '#f43f5e',
  youtube: '#ef4444',
  mastodon: '#818cf8',
  threads: '#a1a1aa',
}

function platformColor(platform: string): string {
  return PLATFORM_COLORS[platform.toLowerCase()] ?? '#6b7280'
}

function formatPlatformLabel(platform: string): string {
  return platform.charAt(0).toUpperCase() + platform.slice(1)
}

interface PlatformDatum {
  name: string
  value: number
  color: string
}

interface Props {
  accounts: EntityAccount[]
}

export function EntityPlatformBreakdown({ accounts }: Props) {
  const chartData = useMemo<PlatformDatum[]>(() => {
    const counts = new Map<string, number>()
    for (const acct of accounts) {
      const key = acct.platform.toLowerCase()
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([platform, count]) => ({
        name: formatPlatformLabel(platform),
        value: count,
        color: platformColor(platform),
      }))
  }, [accounts])

  if (chartData.length === 0) {
    return null
  }

  const total = chartData.reduce((sum, d) => sum + d.value, 0)

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800/60 px-5 py-3">
        <div className="flex items-center gap-2">
          <svg className="h-4 w-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h2 className="text-sm font-semibold text-gray-200">Platform Breakdown</h2>
          <span className="ml-auto rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-mono text-gray-400">
            {total} accounts
          </span>
        </div>
      </div>
      <div className="flex items-center gap-4 px-5 py-4">
        <div style={{ width: 140, height: 140 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={38}
                outerRadius={62}
                paddingAngle={2}
                dataKey="value"
                strokeWidth={0}
              >
                {chartData.map((entry, idx) => (
                  <Cell key={idx} fill={entry.color} fillOpacity={0.9} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#111827',
                  border: '1px solid #374151',
                  borderRadius: 8,
                  fontSize: 12,
                  color: '#e5e7eb',
                }}
                formatter={(value: number, name: string) => [
                  `${value} account${value !== 1 ? 's' : ''} (${((value / total) * 100).toFixed(0)}%)`,
                  name,
                ]}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="flex-1 space-y-1.5">
          {chartData.map((entry) => (
            <div key={entry.name} className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <span className="flex-1 text-xs text-gray-300">{entry.name}</span>
              <span className="font-mono text-xs font-medium text-gray-400">
                {entry.value}
              </span>
              <span className="text-[10px] text-gray-600">
                ({((entry.value / total) * 100).toFixed(0)}%)
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
