'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Stats {
  total: number;
  today: number;
  alerts: number;
}

export function FeedHealthPanel() {
  const { data: stats, isLoading } = useShieldRpc<Stats>('getStats');

  if (isLoading || !stats) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
      </div>
    );
  }

  // Health score: inverse of alert ratio. More alerts = lower health.
  const alertRatio = stats.today > 0 ? stats.alerts / stats.today : 0;
  const healthScore = Math.max(0, Math.min(100, Math.round((1 - alertRatio) * 100)));
  const color = healthScore >= 70 ? 'text-emerald-400' : healthScore >= 40 ? 'text-amber-400' : 'text-red-400';
  const barColor = healthScore >= 70 ? 'bg-emerald-400' : healthScore >= 40 ? 'bg-amber-400' : 'bg-red-400';

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
      {/* Score */}
      <div className="text-center">
        <p className={`text-5xl font-mono font-bold ${color}`}>{healthScore}</p>
        <p className="text-[10px] text-[var(--text-muted)] mt-1 uppercase tracking-wider">Feed Health</p>
      </div>

      {/* Bar */}
      <div className="w-full max-w-xs">
        <div className="h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${barColor}`}
            style={{ width: `${healthScore}%` }}
          />
        </div>
      </div>

      {/* Detail */}
      <div className="flex gap-4 text-center">
        <div>
          <p className="text-sm font-mono font-bold text-[var(--text-primary)]">{stats.today}</p>
          <p className="text-[10px] text-[var(--text-muted)]">scanned</p>
        </div>
        <div>
          <p className="text-sm font-mono font-bold text-red-400">{stats.alerts}</p>
          <p className="text-[10px] text-[var(--text-muted)]">flagged</p>
        </div>
      </div>
    </div>
  );
}
