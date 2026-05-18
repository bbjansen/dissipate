'use client'

import Link from 'next/link'
import type { Route } from 'next'
import { useOverviewStats } from './hooks/useStats'

interface QuickAction {
  label: string
  href: string
  icon: string
  statKey: 'open_campaigns' | 'alerts_24h' | 'accounts' | 'edges'
  accentColor: string
  badgeBg: string
}

const ACTIONS: QuickAction[] = [
  {
    label: 'Detected campaigns',
    href: '/campaigns?status=detected',
    icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
    statKey: 'open_campaigns',
    accentColor: 'text-red-400 hover:text-red-300',
    badgeBg: 'bg-red-500/15 text-red-400',
  },
  {
    label: 'Critical alerts',
    href: '/alerts?severity=critical',
    icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z',
    statKey: 'alerts_24h',
    accentColor: 'text-amber-400 hover:text-amber-300',
    badgeBg: 'bg-amber-500/15 text-amber-400',
  },
  {
    label: 'High-score accounts',
    href: '/accounts?min_coordination=0.7',
    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
    statKey: 'accounts',
    accentColor: 'text-blue-400 hover:text-blue-300',
    badgeBg: 'bg-blue-500/15 text-blue-400',
  },
  {
    label: 'Network overview',
    href: '/network',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
    statKey: 'edges',
    accentColor: 'text-violet-400 hover:text-violet-300',
    badgeBg: 'bg-violet-500/15 text-violet-400',
  },
]

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export function QuickActionsPanel() {
  const { data, isLoading } = useOverviewStats()

  return (
    <div className="rounded-lg border border-gray-800/60 bg-gray-900/80 p-4">
      <div className="mb-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Quick Actions
        </h2>
        <p className="mt-0.5 text-[10px] text-gray-600 font-mono">
          Jump to key views
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ACTIONS.map((action) => {
          const count = data?.[action.statKey] ?? 0
          return (
            <Link
              key={action.href}
              href={action.href as Route}
              className={`group flex flex-col items-center gap-2 rounded-lg border border-gray-800/60 bg-gray-800/30 px-3 py-3 transition-all hover:border-gray-700/60 hover:bg-gray-800/50 ${action.accentColor}`}
            >
              <div className="flex items-center gap-2">
                <svg
                  className="h-4 w-4 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d={action.icon}
                  />
                </svg>
                {isLoading ? (
                  <span className="h-4 w-6 animate-pulse rounded bg-gray-700" />
                ) : (
                  <span
                    className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-mono font-bold ${action.badgeBg}`}
                  >
                    {formatCount(count)}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium text-gray-400 group-hover:text-gray-300 text-center leading-tight">
                {action.label}
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
