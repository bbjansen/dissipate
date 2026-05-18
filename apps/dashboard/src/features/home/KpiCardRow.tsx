'use client'

import clsx from 'clsx'
import { useOverviewStats, type OverviewStats } from './hooks/useStats'

interface KpiCard {
  label: string
  key: keyof OverviewStats
  icon: string
  accentColor: string
  glowColor: string
  format?: (v: number) => string
  criticalThreshold?: number
}

const CARDS: KpiCard[] = [
  {
    label: 'Observations',
    key: 'observations',
    icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
    accentColor: 'text-cyan-400',
    glowColor: 'shadow-cyan-500/20',
  },
  {
    label: 'Accounts',
    key: 'accounts',
    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
    accentColor: 'text-blue-400',
    glowColor: 'shadow-blue-500/20',
  },
  {
    label: 'Edges',
    key: 'edges',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
    accentColor: 'text-violet-400',
    glowColor: 'shadow-violet-500/20',
  },
  {
    label: 'Active Collectors',
    key: 'active_collectors',
    icon: 'M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2',
    accentColor: 'text-emerald-400',
    glowColor: 'shadow-emerald-500/20',
  },
  {
    label: 'Alerts (24h)',
    key: 'alerts_24h',
    icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z',
    accentColor: 'text-amber-400',
    glowColor: 'shadow-amber-500/20',
    criticalThreshold: 50,
  },
  {
    label: 'Open Campaigns',
    key: 'open_campaigns',
    icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
    accentColor: 'text-red-400',
    glowColor: 'shadow-red-500/20',
    criticalThreshold: 5,
  },
]

function formatLargeNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toLocaleString()
}

export function KpiCardRow() {
  const { data, isLoading } = useOverviewStats()

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {CARDS.map((card) => {
        const value = data?.[card.key] ?? 0
        const isCritical =
          card.criticalThreshold != null && value >= card.criticalThreshold

        return (
          <div
            key={card.key}
            className={clsx(
              'group relative rounded-lg border bg-gray-900/80 px-4 py-3 transition-all duration-200',
              isCritical
                ? 'border-red-500/40 shadow-lg shadow-red-500/10'
                : 'border-gray-800/60 hover:border-gray-700/60',
            )}
          >
            {isCritical && (
              <div className="absolute inset-0 rounded-lg bg-red-500/5 pointer-events-none" />
            )}

            <div className="flex items-center gap-2">
              <svg
                className={clsx('h-4 w-4 shrink-0', card.accentColor)}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d={card.icon}
                />
              </svg>
              <span className="text-[11px] font-medium uppercase tracking-wider text-gray-500">
                {card.label}
              </span>
            </div>

            <div className="mt-2">
              {isLoading ? (
                <div className="h-8 w-20 animate-pulse rounded bg-gray-800" />
              ) : (
                <div className="flex items-baseline gap-1.5">
                  <span
                    className={clsx(
                      'font-mono text-2xl font-bold tracking-tight',
                      isCritical ? 'text-red-400' : 'text-gray-100',
                    )}
                  >
                    {card.format
                      ? card.format(value)
                      : formatLargeNumber(value)}
                  </span>
                  {isCritical && (
                    <span className="inline-flex h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                  )}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
