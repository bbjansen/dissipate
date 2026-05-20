'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ActivityPulse } from './ActivityPulse'
import { useOverviewStats } from '@/features/home/hooks/useStats'
import { useSavedViews } from '@/shared/hooks/useSavedViews.hook'
import { ThemeSwitcher } from './ThemeSwitcher'
import { useAuthStore } from '@/shared/stores/auth.store'
import { ConnectXButton } from './ConnectXButton'

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1', badgeKey: 'observations' as const, gated: false },
  { href: '/campaigns', label: 'Campaigns', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2', badgeKey: 'open_campaigns' as const, gated: false },
  { href: '/accounts', label: 'Accounts', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z', badgeKey: 'accounts' as const, gated: false },
  { href: '/entities', label: 'Entities', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4', badgeKey: 'entities' as const, gated: false },
  { href: '/network', label: 'Network', icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1', badgeKey: 'edges' as const, gated: false },
  { href: '/alerts', label: 'Alerts', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9', badgeKey: 'alerts_24h' as const, gated: true },
  { href: '/activity', label: 'Live Feed', icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75', badgeKey: undefined, gated: true },
  { href: '/investigations', label: 'Investigations', icon: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z', badgeKey: undefined, gated: true },
  { href: '/reports', label: 'Reports', icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z', badgeKey: undefined, gated: true },
  { href: '/workspace', label: 'Workspace', icon: 'M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z', badgeKey: undefined, gated: true },
  { href: '/audit', label: 'Audit Log', icon: 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z', badgeKey: undefined, gated: true },
] as const

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

function deriveThreatLevel(stats: { alerts_24h: number; accounts: number } | undefined): {
  label: string
  color: string
  bgColor: string
  glowColor: string
} {
  if (!stats) return { label: 'UNKNOWN', color: 'text-content-muted', bgColor: 'bg-gray-800', glowColor: '' }
  const ratio = stats.accounts > 0 ? stats.alerts_24h / stats.accounts : 0
  if (stats.alerts_24h >= 50 || ratio > 0.5) return { label: 'CRITICAL', color: 'text-red-400', bgColor: 'bg-red-950/50', glowColor: 'shadow-red-500/20 shadow-lg' }
  if (stats.alerts_24h >= 20 || ratio > 0.2) return { label: 'HIGH', color: 'text-orange-400', bgColor: 'bg-orange-950/30', glowColor: 'shadow-orange-500/10 shadow-md' }
  if (stats.alerts_24h >= 5 || ratio > 0.05) return { label: 'ELEVATED', color: 'text-amber-400', bgColor: 'bg-amber-950/20', glowColor: '' }
  return { label: 'LOW', color: 'text-cyan-400', bgColor: 'bg-cyan-950/20', glowColor: '' }
}

const PAGE_BADGES: Record<string, { label: string; color: string }> = {
  '/campaigns': { label: 'CAM', color: 'bg-blue-500/20 text-blue-400' },
  '/accounts': { label: 'ACC', color: 'bg-emerald-500/20 text-emerald-400' },
  '/network': { label: 'NET', color: 'bg-purple-500/20 text-purple-400' },
  '/alerts': { label: 'ALR', color: 'bg-red-500/20 text-red-400' },
  '/entities': { label: 'ENT', color: 'bg-amber-500/20 text-amber-400' },
}

export function Sidebar() {
  const pathname = usePathname()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const { data: stats } = useOverviewStats()
  const threat = deriveThreatLevel(mounted ? stats : undefined)
  const { views, loadView, deleteView } = useSavedViews()
  const [savedViewsOpen, setSavedViewsOpen] = useState(true)
  const [collapsed, setCollapsed] = useState(false)
  const displayedViews = views.slice(0, 10)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const user = useAuthStore((s) => s.user)

  return (
    <aside className={`relative z-30 flex shrink-0 flex-col border-r border-[var(--border-primary)] bg-[var(--bg-secondary)] overflow-y-auto pb-8 transition-all duration-200 ${collapsed ? 'w-14' : 'w-56'}`}>
      {/* Logo */}
      <div className={`pt-4 pb-3 ${collapsed ? 'px-3 flex justify-center' : 'px-5'}`}>
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 border border-cyan-500/20">
            <svg className="h-4 w-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          </div>
          {!collapsed && (
            <div>
              <span className="text-xs font-bold tracking-wider text-[var(--text-primary)]">DISSIPATE</span>
              <span className="block text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">CIB Detection</span>
            </div>
          )}
        </div>
      </div>

      {/* Threat Level Indicator */}
      {collapsed ? (
        <div className={`mx-2 mb-3 flex justify-center rounded-lg border border-border py-2 ${threat.bgColor}`}>
          <span className={`text-[9px] font-bold font-mono ${threat.color}`}>{threat.label.slice(0, 4)}</span>
        </div>
      ) : (
        <div className={`mx-4 mb-4 rounded-lg border border-border px-3 py-2.5 ${threat.bgColor} ${threat.glowColor} transition-all duration-500`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-widest text-content-muted uppercase">Threat Level</span>
            <span className={`text-xs font-bold font-mono tracking-wider ${threat.color}`}>{threat.label}</span>
          </div>
          {stats && (
            <div className="mt-1.5">
              <div className="h-1 rounded-full bg-gray-800 overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-700 ease-out ${
                  threat.label === 'CRITICAL' ? 'bg-red-500 w-full'
                  : threat.label === 'HIGH' ? 'bg-orange-500 w-3/4'
                  : threat.label === 'ELEVATED' ? 'bg-amber-500 w-1/2'
                  : 'bg-cyan-500 w-1/4'
                }`} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Divider */}
      {!collapsed && <div className="mx-4 mb-2 border-t border-[var(--border-primary)]" />}

      {/* Navigation Label */}
      {!collapsed && (
        <div className="px-5 pb-2 pt-1">
          <span className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">Navigation</span>
        </div>
      )}

      {/* Nav Items */}
      <nav className="flex-1 space-y-0.5 px-2">
        {NAV_ITEMS.map(({ href, label, icon, badgeKey, gated }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
          const badgeValue = mounted && badgeKey ? stats?.[badgeKey] : undefined
          const isAlertBadge = badgeKey === 'alerts_24h'

          return (
            <Link
              key={href}
              href={href as string}
              title={collapsed ? label : undefined}
              className={`group relative flex items-center rounded-lg py-2 text-xs transition-all duration-200 ${
                collapsed ? 'justify-center px-2' : 'gap-3 px-3'
              } ${
                active
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
              }`}
            >
              {/* Active left accent bar */}
              {active && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-0.5 rounded-r-full bg-[var(--accent-primary)]" />
              )}

              <svg
                className={`h-4 w-4 shrink-0 transition-colors duration-200 ${
                  active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'
                }`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
              </svg>

              {!collapsed && <span className="flex-1">{label}</span>}

              {/* Live stat badge */}
              {!collapsed && badgeValue != null && badgeValue > 0 && (
                <span
                  className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-mono font-semibold transition-all duration-300 ${
                    isAlertBadge && badgeValue >= 10
                      ? 'bg-red-500/20 text-red-400 ring-1 ring-red-500/30'
                      : isAlertBadge && badgeValue > 0
                        ? 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/20'
                        : 'bg-gray-800 text-content-secondary'
                  }`}
                >
                  {formatCompact(badgeValue)}
                </span>
              )}

              {/* Lock icon for gated items */}
              {!collapsed && gated && !isAuthenticated && (
                <svg className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                </svg>
              )}
            </Link>
          )
        })}

        {/* Profile — only when authenticated */}
        {isAuthenticated && (
          <Link
            href="/profile"
            title={collapsed ? 'Profile' : undefined}
            className={`group relative flex items-center rounded-lg py-2 text-xs transition-all duration-200 ${
              collapsed ? 'justify-center px-2' : 'gap-3 px-3'
            } ${
              pathname === '/profile'
                ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
            }`}
          >
            {user?.x_avatar_url ? (
              <img src={user.x_avatar_url} alt="" className="h-4 w-4 rounded-full shrink-0" />
            ) : (
              <svg className="h-4 w-4 shrink-0 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
              </svg>
            )}
            {!collapsed && <span className="flex-1">Profile</span>}
          </Link>
        )}

        {/* Connect with X — only when not authenticated */}
        {!isAuthenticated && !collapsed && (
          <div className="px-2 pt-2">
            <ConnectXButton size="sm" className="w-full justify-center" />
          </div>
        )}
      </nav>

      {/* Saved Views Section — hidden when collapsed */}
      {!collapsed && <div className="mx-2 mt-3 border-t border-[var(--border-primary)] pt-3">
        <button
          type="button"
          onClick={() => setSavedViewsOpen(prev => !prev)}
          className="flex w-full items-center justify-between px-3 py-1"
        >
          <span className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">Saved Views</span>
          <svg
            className={`h-3 w-3 text-content-muted transition-transform ${savedViewsOpen ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {savedViewsOpen && (
          <div className="mt-1.5 max-h-48 overflow-y-auto space-y-0.5 px-1">
            {displayedViews.length === 0 ? (
              <p className="px-3 py-2 text-[10px] text-content-muted leading-relaxed">
                No saved views — use the save button on any filter bar
              </p>
            ) : (
              displayedViews.map(view => {
                const badge = PAGE_BADGES[view.page] ?? { label: '???', color: 'bg-gray-700 text-gray-400' }
                return (
                  <div
                    key={view.id}
                    className="group flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors hover:bg-white/[0.04]"
                  >
                    <button
                      type="button"
                      onClick={() => loadView(view.id)}
                      className="flex flex-1 items-center gap-2 truncate text-left"
                    >
                      <span className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold ${badge.color}`}>
                        {badge.label}
                      </span>
                      <span className="truncate text-content group-hover:text-content">{view.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); deleteView(view.id) }}
                      className="shrink-0 rounded p-0.5 text-content-muted opacity-0 transition-all hover:text-red-400 group-hover:opacity-100"
                      aria-label={`Delete ${view.name}`}
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                      </svg>
                    </button>
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>}

      {/* Theme Switcher */}
      <div className={`mt-auto border-t border-[var(--border-primary)] pt-3 pb-1 flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
        {!collapsed && <span className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">Theme</span>}
        <ThemeSwitcher />
      </div>

      {/* Bottom Section: Live Stats Summary */}
      {!collapsed && <div className="border-t border-[var(--border-primary)] px-4 py-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">Ingest Rate</span>
            <ActivityPulse />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">Collectors</span>
            <span className="text-xs font-mono text-[var(--text-secondary)]">
              {stats?.active_collectors != null ? formatCompact(stats.active_collectors) : '--'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">Observations</span>
            <span className="text-xs font-mono text-[var(--accent-primary)]">
              {stats?.observations != null ? formatCompact(stats.observations) : '--'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">Alerts 24h</span>
            <span className={`text-xs font-mono ${
              stats?.alerts_24h != null && stats.alerts_24h >= 10 ? 'text-red-400' : 'text-content'
            }`}>
              {stats?.alerts_24h != null ? formatCompact(stats.alerts_24h) : '--'}
            </span>
          </div>
        </div>
      </div>}

      {/* Personal Stats — only when authenticated */}
      {!collapsed && isAuthenticated && user && (
        <div className="border-t border-[var(--border-primary)] px-4 py-3">
          <div className="flex items-center gap-2 mb-2">
            {user.x_avatar_url ? (
              <img src={user.x_avatar_url} alt="" className="h-4 w-4 rounded-full" />
            ) : (
              <div className="h-4 w-4 rounded-full bg-blue-500/20" />
            )}
            <span className="text-[10px] font-semibold tracking-widest text-blue-400 uppercase">@{user.x_handle}</span>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">Tier</span>
              <span className={`text-[10px] font-mono font-semibold ${
                user.collector_tier >= 2 ? 'text-blue-400' : user.collector_tier === 1 ? 'text-emerald-400' : 'text-[var(--text-muted)]'
              }`}>
                {user.collector_tier === 0 ? 'None' : `Tier ${user.collector_tier}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">Tokens</span>
              <span className="text-[10px] font-mono text-[var(--accent-primary)]">{formatCompact(user.token_balance)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Collapse toggle */}
      <button
        type="button"
        onClick={() => setCollapsed(c => !c)}
        className="mx-3 mt-auto mb-2 flex items-center justify-center rounded-md p-1.5 text-content-muted transition-colors hover:bg-gray-800/50 hover:text-content-secondary"
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        <svg className={`h-3.5 w-3.5 transition-transform ${collapsed ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M18.75 19.5l-7.5-7.5 7.5-7.5m-6 15L5.25 12l7.5-7.5" />
        </svg>
      </button>
    </aside>
  )
}
