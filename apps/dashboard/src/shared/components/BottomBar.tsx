'use client'

import { usePathname } from 'next/navigation'
import { useState, useEffect, useContext } from 'react'
import Link from 'next/link'
import { useQueryClient } from '@tanstack/react-query'
import { SocketContext } from '@/shared/providers/SocketProvider'
import { useOverviewStats } from '@/features/home/hooks/useStats'
// LayoutProfileSwitcher moved to DockviewWorkspace toolbar per page

const ROUTE_NAMES: Record<string, string> = {
  '/': 'Overview',
  '/campaigns': 'Campaigns',
  '/accounts': 'Accounts',
  '/network': 'Network',
  '/entities': 'Entities',
  '/alerts': 'Alerts',
}

function resolvePageName(pathname: string): string {
  if (ROUTE_NAMES[pathname]) return ROUTE_NAMES[pathname]
  for (const [route, name] of Object.entries(ROUTE_NAMES)) {
    if (route !== '/' && pathname.startsWith(route)) return name
  }
  return pathname.slice(1) || 'Overview'
}

function formatElapsed(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  if (seconds < 5) return 'just now'
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  return `${minutes}m ago`
}

export function BottomBar() {
  const pathname = usePathname()
  const { status } = useContext(SocketContext)
  const { data: stats } = useOverviewStats()
  const queryClient = useQueryClient()

  const [lastRefreshLabel, setLastRefreshLabel] = useState('--')

  useEffect(() => {
    function update() {
      const queryCache = queryClient.getQueryCache()
      const queries = queryCache.getAll()
      let latestUpdate = 0
      for (const query of queries) {
        if (query.state.dataUpdatedAt > latestUpdate) {
          latestUpdate = query.state.dataUpdatedAt
        }
      }
      if (latestUpdate > 0) {
        setLastRefreshLabel(formatElapsed(Date.now() - latestUpdate))
      } else {
        setLastRefreshLabel('--')
      }
    }

    update()
    const interval = setInterval(update, 10_000)
    return () => clearInterval(interval)
  }, [queryClient])

  const pageName = resolvePageName(pathname)

  const statusDotColor =
    status === 'connected'
      ? 'bg-emerald-500'
      : status === 'connecting'
        ? 'bg-amber-500'
        : 'bg-gray-600'

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 h-7 border-t border-[var(--border-primary)] backdrop-blur-sm px-4 flex items-center justify-between text-[10px] text-[var(--text-muted)]" style={{ backgroundColor: 'color-mix(in srgb, var(--bg-primary) 95%, transparent)' }}>
      {/* Left: current page + layout profile switcher */}
      <div className="flex items-center gap-2">
        <span className="font-medium tracking-wide uppercase">{pageName}</span>
      </div>

      {/* Center: last refresh */}
      <span className="tabular-nums">
        Last refresh: {lastRefreshLabel}
      </span>

      {/* Right: personal link + observations + shortcuts + connection dot */}
      <div className="flex items-center gap-3">
        <Link
          href="/personal"
          className="flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors hover:bg-[var(--bg-card-hover)]"
          title="Personal Threat Monitor"
        >
          <svg className="h-3 w-3 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span className="text-cyan-400 font-medium">Personal</span>
        </Link>
        {stats?.observations != null && (
          <span className="tabular-nums">
            {stats.observations.toLocaleString()} obs
          </span>
        )}
        <span className="text-content-muted">? Shortcuts</span>
        <span className={`h-1.5 w-1.5 rounded-full ${statusDotColor}`} />
      </div>
    </div>
  )
}
