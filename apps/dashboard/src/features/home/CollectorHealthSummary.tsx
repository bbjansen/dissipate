'use client'

import { useCollectorHealth, type CollectorHealthBucket } from './hooks/useStats'

const TIER_COLORS: Record<string, string> = {
  verified:   'bg-green-500',
  trusted:    'bg-blue-500',
  unverified: 'bg-amber-500',
  probation:  'bg-red-500',
}

const DEFAULT_COLOR = 'bg-gray-500'

function TierBar({ buckets, total }: { buckets: CollectorHealthBucket[]; total: number }) {
  if (total === 0) return <div className="h-3 rounded-full bg-gray-800" />

  return (
    <div className="flex h-3 overflow-hidden rounded-full">
      {buckets.map((b) => {
        const pct = (b.count / total) * 100
        if (pct === 0) return null
        return (
          <div
            key={b.trust_tier}
            className={TIER_COLORS[b.trust_tier] ?? DEFAULT_COLOR}
            style={{ width: `${pct}%` }}
            title={`${b.trust_tier}: ${b.count} (${pct.toFixed(0)}%)`}
          />
        )
      })}
    </div>
  )
}

export function CollectorHealthSummary() {
  const { data, isLoading, isError } = useCollectorHealth()

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Collector Health</h2>
        <div className="h-3 animate-pulse rounded-full bg-gray-800" />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Collector Health</h2>
        <p className="text-sm text-red-400">Failed to load collector data.</p>
      </div>
    )
  }

  const total = data.reduce((sum, b) => sum + b.count, 0)

  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
      <h2 className="text-sm font-medium text-gray-400 mb-4">Collector Health</h2>

      <TierBar buckets={data} total={total} />

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {data.map((b) => (
          <div key={b.trust_tier} className="text-center">
            <p className="text-lg font-bold text-white">{b.count}</p>
            <p className="text-xs text-gray-500 capitalize">{b.trust_tier}</p>
            <p className="text-xs text-gray-600">avg {b.avg_trust_score.toFixed(2)}</p>
          </div>
        ))}
      </div>

      <p className="mt-3 text-xs text-gray-600">{total} active collectors</p>
    </div>
  )
}
