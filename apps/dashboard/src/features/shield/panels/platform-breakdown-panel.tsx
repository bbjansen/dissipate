'use client';

import { useShieldRpc } from '../hooks/use-shield-rpc';

interface Stats {
  platforms: { platform: string; count: number }[];
  total: number;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const PLATFORM_COLORS: Record<string, string> = {
  x_twitter: 'bg-sky-400',
  x: 'bg-sky-400',
  twitter: 'bg-sky-400',
  facebook: 'bg-blue-400',
  instagram: 'bg-pink-400',
  youtube: 'bg-red-400',
  tiktok: 'bg-fuchsia-400',
  reddit: 'bg-orange-400',
  telegram: 'bg-cyan-400',
  mastodon: 'bg-indigo-400',
  bluesky: 'bg-blue-400',
  threads: 'bg-gray-400',
  default: 'bg-gray-400',
};

export function PlatformBreakdownPanel() {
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
          Failed to load platform data
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const platforms = stats?.platforms ?? [];
  const total = platforms.reduce((sum, p) => sum + p.count, 0) || 1;

  if (!stats || platforms.length === 0) {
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
            d="M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No platform data yet</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Browse X.com with the extension active to start collecting data
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
      {/* Stacked bar */}
      <div className="w-full max-w-xs">
        <div className="h-3 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden flex">
          {platforms.map((p) => {
            const pct = Math.round((p.count / total) * 100);
            return (
              <div
                key={p.platform}
                className={`h-full ${PLATFORM_COLORS[p.platform] ?? PLATFORM_COLORS.default} transition-all relative group`}
                style={{ width: `${(p.count / total) * 100}%` }}
                title={`${p.platform}: ${formatCompact(p.count)} (${pct}%)`}
              />
            );
          })}
        </div>
      </div>

      {/* Legend with percentages */}
      <div className="space-y-2 w-full max-w-xs">
        {platforms.map((p) => {
          const pct = Math.round((p.count / total) * 100);
          return (
            <div key={p.platform} className="flex items-center gap-2">
              <div
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${PLATFORM_COLORS[p.platform] ?? PLATFORM_COLORS.default}`}
              />
              <span className="text-xs text-[var(--text-secondary)] flex-1 capitalize">
                {p.platform.replace('_', ' ')}
              </span>
              <span className="text-xs font-mono text-[var(--text-primary)]">
                {formatCompact(p.count)}
              </span>
              <span className="text-[10px] font-mono text-[var(--text-muted)] w-8 text-right">
                {pct}%
              </span>
            </div>
          );
        })}
      </div>

      {/* Total */}
      <p className="text-[10px] text-[var(--text-muted)]">
        {formatCompact(total)} total observations
      </p>
    </div>
  );
}
