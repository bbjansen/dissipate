'use client'

import clsx from 'clsx'
import { useAlerts } from './hooks/useAlerts'

const SEVERITY_CARDS = [
  { key: 'critical', label: 'Critical', border: 'border-red-500', text: 'text-red-400', bg: 'bg-red-500/10' },
  { key: 'high', label: 'High', border: 'border-orange-500', text: 'text-orange-400', bg: 'bg-orange-500/10' },
  { key: 'medium', label: 'Medium', border: 'border-yellow-500', text: 'text-yellow-400', bg: 'bg-yellow-500/10' },
  { key: 'low', label: 'Low', border: 'border-gray-500', text: 'text-gray-400', bg: 'bg-gray-500/10' },
] as const

export function AlertStats() {
  const { data, isLoading } = useAlerts({ page: 1, limit: 1000, since: new Date(Date.now() - 86_400_000).toISOString() })

  const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 }
  if (data) {
    for (const alert of data.data) {
      if (alert.severity in counts) counts[alert.severity]++
    }
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {SEVERITY_CARDS.map((s) => (
          <div key={s.key} className="h-20 animate-pulse rounded-xl bg-gray-900 border border-gray-800" />
        ))}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {SEVERITY_CARDS.map((s) => (
        <div
          key={s.key}
          className={clsx(
            'rounded-xl border-l-4 bg-gray-900 border border-gray-800 p-4',
            s.border,
          )}
        >
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">{s.label}</p>
          <p className={clsx('mt-1 text-2xl font-bold', s.text)}>{counts[s.key]}</p>
          <p className="text-xs text-gray-500 mt-1">Last 24h</p>
        </div>
      ))}
    </div>
  )
}
