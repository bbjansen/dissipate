'use client';

import { usePathname } from 'next/navigation';
import { useState, useEffect, useContext } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { SocketContext } from '@/shared/providers/socket-provider';
import { useOverviewStats } from '@/features/home/hooks/use-stats';
import { useAuthStore } from '@/shared/stores/auth.store';

const ROUTE_NAMES: Record<string, string> = {
  '/': 'Overview',
  '/campaigns': 'Campaigns',
  '/accounts': 'Accounts',
  '/network': 'Network',
  '/entities': 'Entities',
  '/alerts': 'Alerts',
};

function resolvePageName(pathname: string): string {
  if (ROUTE_NAMES[pathname]) return ROUTE_NAMES[pathname];
  for (const [route, name] of Object.entries(ROUTE_NAMES)) {
    if (route !== '/' && pathname.startsWith(route)) return name;
  }
  return pathname.slice(1) || 'Overview';
}

function formatElapsed(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ago`;
}

export function BottomBar() {
  const pathname = usePathname();
  const { status } = useContext(SocketContext);
  const { data: stats } = useOverviewStats();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);

  const [lastRefreshLabel, setLastRefreshLabel] = useState('--');

  useEffect(() => {
    function update() {
      const queryCache = queryClient.getQueryCache();
      const queries = queryCache.getAll();
      let latestUpdate = 0;
      for (const query of queries) {
        if (query.state.dataUpdatedAt > latestUpdate) {
          latestUpdate = query.state.dataUpdatedAt;
        }
      }
      if (latestUpdate > 0) {
        setLastRefreshLabel(formatElapsed(Date.now() - latestUpdate));
      } else {
        setLastRefreshLabel('--');
      }
    }

    update();
    const interval = setInterval(update, 10_000);
    return () => clearInterval(interval);
  }, [queryClient]);

  const pageName = resolvePageName(pathname);

  const statusDotColor =
    status === 'connected'
      ? 'bg-emerald-500'
      : status === 'connecting'
        ? 'bg-amber-500'
        : 'bg-gray-600';

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 h-7 border-t border-[var(--border-primary)] backdrop-blur-sm px-4 flex items-center justify-between text-[10px] text-[var(--text-muted)]"
      style={{ backgroundColor: 'color-mix(in srgb, var(--bg-primary) 95%, transparent)' }}
    >
      {/* Left: current page + user info */}
      <div className="flex items-center gap-3">
        <span className="font-medium tracking-wide uppercase">{pageName}</span>
        {isAuthenticated && user && (
          <>
            <span className="text-[var(--border-primary)]">|</span>
            <span className="text-blue-400 font-medium">@{user.x_handle}</span>
          </>
        )}
      </div>

      {/* Center: last refresh */}
      <span className="tabular-nums">Last refresh: {lastRefreshLabel}</span>

      {/* Right: extension + personal links + observations + shortcuts + connection dot */}
      <div className="flex items-center gap-3">
        <Link
          href="/shield"
          className="flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors hover:bg-[var(--bg-card-hover)]"
          title="Local Extension Analysis (Tier 1)"
        >
          <svg
            className="h-3 w-3 text-emerald-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
            />
          </svg>
          <span className="text-emerald-400 font-medium">Shield</span>
        </Link>
        <Link
          href="/radar"
          className="flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors hover:bg-[var(--bg-card-hover)]"
          title="Threat Watcher (Tier 2)"
        >
          <svg
            className="h-3 w-3 text-blue-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <circle cx="12" cy="12" r="10" />
            <circle cx="12" cy="12" r="6" strokeOpacity="0.4" />
          </svg>
          <span className="text-blue-400 font-medium">Radar</span>
        </Link>
        {stats?.observations != null && (
          <span className="tabular-nums">{stats.observations.toLocaleString()} obs</span>
        )}
        <span className="text-content-muted">? Shortcuts</span>
        <span className={`h-1.5 w-1.5 rounded-full ${statusDotColor}`} />
      </div>
    </div>
  );
}
