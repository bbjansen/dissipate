'use client';

import { useShieldRpc } from '../hooks/use-shield-rpc';

interface Stats {
  total: number;
  today: number;
  alerts: number;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function healthLabel(score: number): { text: string; className: string } {
  if (score >= 70) return { text: 'Healthy', className: 'text-emerald-400' };
  if (score >= 40) return { text: 'Moderate', className: 'text-amber-400' };
  return { text: 'At Risk', className: 'text-red-400' };
}

export function FeedHealthPanel() {
  const { data: stats, isLoading, error } = useShieldRpc<Stats>('getStats');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
        <svg
          className="h-8 w-8 text-[var(--accent-danger)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
          />
        </svg>
        <p className="text-xs text-[var(--accent-danger)] text-center">
          Failed to load health data
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
        <svg
          className="h-8 w-8 text-[var(--text-muted)]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 3v11.25A2.25 2.25 0 0 0 6 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0 1 18 16.5h-2.25m-7.5 0h7.5m-7.5 0-1 3m8.5-3 1 3m0 0 .5 1.5m-.5-1.5h-9.5m0 0-.5 1.5"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No feed data yet</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Browse X.com with the extension active to start collecting data
        </p>
      </div>
    );
  }

  const alertRatio = stats.today > 0 ? stats.alerts / stats.today : 0;
  const healthScore = Math.max(0, Math.min(100, Math.round((1 - alertRatio) * 100)));
  const color =
    healthScore >= 70 ? 'text-emerald-400' : healthScore >= 40 ? 'text-amber-400' : 'text-red-400';
  const barColor =
    healthScore >= 70 ? 'bg-emerald-400' : healthScore >= 40 ? 'bg-amber-400' : 'bg-red-400';
  const label = healthLabel(healthScore);

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
      {/* Live indicator */}
      <div className="flex items-center gap-1 self-end" title="Auto-refreshing">
        <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
        <span className="text-[9px] text-[var(--text-muted)] uppercase">live</span>
      </div>

      {/* Score */}
      <div className="text-center">
        <p className={`text-5xl font-mono font-bold ${color}`}>{healthScore}</p>
        <p className={`text-xs font-semibold mt-1 ${label.className}`}>{label.text}</p>
        <p className="text-[10px] text-[var(--text-muted)] mt-0.5 uppercase tracking-wider">
          Feed Health
        </p>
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
          <p className="text-sm font-mono font-bold text-[var(--text-primary)]">
            {formatCompact(stats.today)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">scanned</p>
        </div>
        <div>
          <p className="text-sm font-mono font-bold text-[var(--accent-danger)]">
            {formatCompact(stats.alerts)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">flagged</p>
        </div>
        <div>
          <p className="text-sm font-mono font-bold text-[var(--text-secondary)]">
            {formatCompact(stats.total)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)]">all time</p>
        </div>
      </div>
    </div>
  );
}
