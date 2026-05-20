'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Stats {
  total: number;
  today: number;
  week: number;
  tier: number;
  version: string;
  alerts: number;
}

export function ShieldStatusPanel() {
  const { data: stats, isLoading, error } = useShieldRpc<Stats>('getStats');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-xs text-red-400">Extension unavailable</p>
      </div>
    );
  }

  const isActive = stats.total > 0;

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Status indicator */}
      <div className="flex items-center gap-3">
        <div className="relative">
          <svg className="h-10 w-10" viewBox="0 0 64 64" fill="none">
            <path
              d="M32 4L8 16v16c0 14.4 10.24 27.84 24 32 13.76-4.16 24-17.6 24-32V16L32 4z"
              stroke={isActive ? '#22c55e' : '#6b7280'}
              strokeWidth="2"
              fill="none"
            />
            <path d="M24 32l5.5 5.5L40 26" stroke={isActive ? '#22c55e' : '#6b7280'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {isActive && (
            <div className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          )}
        </div>
        <div>
          <p className={`text-sm font-bold ${isActive ? 'text-emerald-400' : 'text-[var(--text-muted)]'}`}>
            {isActive ? 'ACTIVE' : 'IDLE'}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">v{stats.version} — Tier {stats.tier}</p>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 gap-3 flex-1">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Total</span>
          <p className="text-lg font-mono font-bold text-[var(--text-primary)] mt-1">
            {stats.total >= 1000 ? `${(stats.total / 1000).toFixed(1)}K` : stats.total}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Today</span>
          <p className="text-lg font-mono font-bold text-[var(--accent-primary)] mt-1">{stats.today}</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Alerts</span>
          <p className={`text-lg font-mono font-bold mt-1 ${stats.alerts > 0 ? 'text-red-400' : 'text-[var(--text-muted)]'}`}>
            {stats.alerts}
          </p>
        </div>
      </div>
    </div>
  );
}
