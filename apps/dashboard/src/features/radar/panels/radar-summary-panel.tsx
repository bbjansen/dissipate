'use client';

import { useRadarWatchlists, useRadarEventStats } from '../hooks/use-radar-rpc';

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function RadarSummaryPanel() {
  const { data: watchlists, isLoading: wlLoading } = useRadarWatchlists();
  const { data: stats, isLoading: statsLoading, dataUpdatedAt } = useRadarEventStats();

  const isLoading = wlLoading || statsLoading;

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const activeCount = watchlists?.filter((w) => w.enabled).length ?? 0;
  const totalItems = watchlists?.length ?? 0;
  const eventsToday = stats?.total ?? 0;
  const alertTypes = Object.keys(stats?.by_type ?? {}).length;

  // Find the top-spiking watchlist item
  const topItem = stats?.by_watchlist_item
    ? Object.entries(stats.by_watchlist_item).sort(([, a], [, b]) => b - a)[0]
    : null;

  const topItemLabel = topItem
    ? (watchlists?.find((w) => w.id === topItem[0])?.item_value ?? topItem[0])
    : null;

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      {/* Status indicator */}
      <div className="flex items-center gap-3">
        <div className="relative">
          <svg className="h-10 w-10" viewBox="0 0 64 64" fill="none">
            <circle
              cx="32"
              cy="32"
              r="28"
              stroke={activeCount > 0 ? 'var(--accent-primary)' : 'var(--text-muted)'}
              strokeWidth="1.5"
              fill="none"
            />
            <circle
              cx="32"
              cy="32"
              r="18"
              stroke="var(--accent-primary)"
              strokeWidth="1"
              strokeOpacity="0.4"
              fill="none"
            />
            <circle
              cx="32"
              cy="32"
              r="8"
              stroke="var(--accent-primary)"
              strokeWidth="1"
              strokeOpacity="0.3"
              fill="none"
            />
            <line
              x1="32"
              y1="32"
              x2="32"
              y2="6"
              stroke="var(--accent-primary)"
              strokeWidth="1.5"
              strokeOpacity="0.6"
            >
              <animateTransform
                attributeName="transform"
                type="rotate"
                from="0 32 32"
                to="360 32 32"
                dur="4s"
                repeatCount="indefinite"
              />
            </line>
          </svg>
          {activeCount > 0 && (
            <div className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-blue-400 animate-[pulse-subtle_2s_ease-in-out_infinite]" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p
              className={`text-sm font-bold ${activeCount > 0 ? 'text-blue-400' : 'text-[var(--text-muted)]'}`}
            >
              {activeCount > 0 ? 'SCANNING' : 'IDLE'}
            </p>
            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase bg-blue-500/20 text-blue-400">
              {activeCount} active
            </span>
          </div>
          <p className="text-[10px] text-[var(--text-muted)]">
            {totalItems} watchlist items configured
          </p>
        </div>
        {activeCount > 0 && (
          <div className="flex items-center gap-1 shrink-0" title="Auto-refreshing">
            <div className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
            <span className="text-[9px] text-[var(--text-muted)] uppercase">live</span>
          </div>
        )}
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 gap-3 flex-1">
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Events 24h
          </span>
          <p className="text-lg font-mono font-bold text-[var(--text-primary)] mt-1">
            {formatCompact(eventsToday)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Alert Types
          </span>
          <p className="text-lg font-mono font-bold text-[var(--accent-primary)] mt-1">
            {alertTypes}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            Top Spike
          </span>
          <p className="text-sm font-mono font-bold text-blue-400 mt-1 truncate">
            {topItemLabel ?? '-'}
          </p>
          {topItem && <p className="text-[10px] text-[var(--text-muted)]">{topItem[1]} events</p>}
        </div>
      </div>

      {/* Type breakdown */}
      {stats?.by_type && Object.keys(stats.by_type).length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            By Type
          </span>
          {Object.entries(stats.by_type)
            .sort(([, a], [, b]) => b - a)
            .map(([type, count]) => (
              <div key={type} className="flex items-center gap-2">
                <span className="text-[10px] text-[var(--text-secondary)] flex-1 truncate">
                  {type}
                </span>
                <span className="text-[10px] font-mono text-[var(--text-primary)]">{count}</span>
              </div>
            ))}
        </div>
      )}

      {/* Last updated */}
      {dataUpdatedAt > 0 && (
        <p className="text-[9px] text-[var(--text-muted)] text-right">
          Updated {new Date(dataUpdatedAt).toLocaleTimeString()}
        </p>
      )}
    </div>
  );
}
