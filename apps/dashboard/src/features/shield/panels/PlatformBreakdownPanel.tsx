'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Stats {
  platforms: { platform: string; count: number }[];
  total: number;
}

const PLATFORM_COLORS: Record<string, string> = {
  x_twitter: 'bg-blue-400',
  x: 'bg-blue-400',
  twitter: 'bg-blue-400',
  reddit: 'bg-orange-400',
  mastodon: 'bg-purple-400',
  bluesky: 'bg-sky-400',
  default: 'bg-gray-400',
};

export function PlatformBreakdownPanel() {
  const { data: stats, isLoading } = useShieldRpc<Stats>('getStats');

  if (isLoading || !stats) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const platforms = stats.platforms ?? [];
  const total = platforms.reduce((sum, p) => sum + p.count, 0) || 1;

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
      {/* Donut-like visualization using stacked bars */}
      <div className="w-full max-w-xs">
        <div className="h-3 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden flex">
          {platforms.map((p) => (
            <div
              key={p.platform}
              className={`h-full ${PLATFORM_COLORS[p.platform] ?? PLATFORM_COLORS.default}`}
              style={{ width: `${(p.count / total) * 100}%` }}
            />
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="space-y-2 w-full max-w-xs">
        {platforms.map((p) => (
          <div key={p.platform} className="flex items-center gap-2">
            <div className={`h-2.5 w-2.5 rounded-full shrink-0 ${PLATFORM_COLORS[p.platform] ?? PLATFORM_COLORS.default}`} />
            <span className="text-xs text-[var(--text-secondary)] flex-1 capitalize">{p.platform.replace('_', ' ')}</span>
            <span className="text-xs font-mono text-[var(--text-primary)]">{p.count}</span>
            <span className="text-[10px] text-[var(--text-muted)]">{Math.round((p.count / total) * 100)}%</span>
          </div>
        ))}
      </div>

      {platforms.length === 0 && (
        <p className="text-xs text-[var(--text-muted)]">No data yet</p>
      )}
    </div>
  );
}
