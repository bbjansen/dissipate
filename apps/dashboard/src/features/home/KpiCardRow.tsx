'use client'

import { useOverviewStats, type OverviewStats } from './hooks/useStats'

interface KpiCard {
  label: string
  key: keyof OverviewStats
  icon: string
}

const CARDS: KpiCard[] = [
  { label: 'Observations', key: 'observations', icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z' },
  { label: 'Accounts', key: 'accounts', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
  { label: 'Edges', key: 'edges', icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1' },
  { label: 'Active Collectors', key: 'active_collectors', icon: 'M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2' },
]

export function KpiCardRow() {
  const { data, isLoading } = useOverviewStats()

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {CARDS.map((card) => (
        <div
          key={card.key}
          className="rounded-xl bg-gray-900 px-5 py-4 border border-gray-800"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-gray-800 p-2">
              <svg
                className="h-5 w-5 text-blue-400"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d={card.icon} />
              </svg>
            </div>
            <span className="text-sm text-gray-400">{card.label}</span>
          </div>
          <div className="mt-3">
            {isLoading ? (
              <div className="h-8 w-24 animate-pulse rounded bg-gray-800" />
            ) : (
              <span className="text-2xl font-bold text-white">
                {(data?.[card.key] ?? 0).toLocaleString()}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
