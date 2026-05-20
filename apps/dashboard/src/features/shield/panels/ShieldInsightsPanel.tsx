'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Stats {
  total: number;
  today: number;
  alerts: number;
}

interface CoActionAlert {
  text_hash: string;
  author_count: number;
  latest: string;
}

export function ShieldInsightsPanel() {
  const { data: stats } = useShieldRpc<Stats>('getStats');
  const { data: coActions } = useShieldRpc<{ items: CoActionAlert[] }>('getCoActionAlerts');

  const threatsToday = stats?.alerts ?? 0;
  const coordinated = coActions?.items?.length ?? 0;

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Hero stat */}
      <div className="rounded-xl bg-emerald-500/[0.05] border border-emerald-500/20 p-4 text-center">
        <p className="text-[10px] text-emerald-400 uppercase tracking-widest font-bold">Shield Protected You From</p>
        <p className="text-4xl font-mono font-bold text-emerald-400 mt-2">{threatsToday}</p>
        <p className="text-xs text-[var(--text-secondary)] mt-1">threats today</p>
      </div>

      {/* Breakdown */}
      <div className="grid grid-cols-2 gap-3 flex-1">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-red-400" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Flagged</span>
          </div>
          <p className="text-lg font-mono font-bold text-red-400">{threatsToday}</p>
          <p className="text-[10px] text-[var(--text-muted)]">suspicious items</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Coordinated</span>
          </div>
          <p className="text-lg font-mono font-bold text-amber-400">{coordinated}</p>
          <p className="text-[10px] text-[var(--text-muted)]">attack patterns</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Scanned</span>
          </div>
          <p className="text-lg font-mono font-bold text-[var(--accent-primary)]">{stats?.today ?? 0}</p>
          <p className="text-[10px] text-[var(--text-muted)]">observations today</p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-2 w-2 rounded-full bg-purple-400" />
            <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Total</span>
          </div>
          <p className="text-lg font-mono font-bold text-purple-400">
            {(stats?.total ?? 0) >= 1000 ? `${((stats?.total ?? 0) / 1000).toFixed(1)}K` : stats?.total ?? 0}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">all time</p>
        </div>
      </div>
    </div>
  );
}
