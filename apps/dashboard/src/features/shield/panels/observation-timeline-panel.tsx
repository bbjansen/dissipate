'use client';

import { useState } from 'react';
import { useShieldRpc } from '../hooks/use-shield-rpc';

interface Observation {
  observed_at: string;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function binByHour(items: Observation[]): { hour: string; count: number; isCurrent: boolean }[] {
  const bins: Record<string, number> = {};
  const hours: string[] = [];
  const now = new Date();
  const currentHourKey = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  for (let i = 0; i < 24; i++) {
    const d = new Date(Date.now() - (23 - i) * 60 * 60 * 1000);
    const key = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    bins[key] = 0;
    hours.push(key);
  }

  for (const item of items) {
    const d = new Date(item.observed_at);
    const key = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (key in bins) bins[key]++;
  }

  return hours.map((hour) => ({
    hour,
    count: bins[hour],
    isCurrent: hour === currentHourKey,
  }));
}

export function ObservationTimelinePanel() {
  const { data, isLoading, error } = useShieldRpc<{ items: Observation[]; total: number }>(
    'getObservations',
    { limit: 500 }
  );
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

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
        <p className="text-xs text-[var(--accent-danger)] text-center">Failed to load timeline</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const items = data?.items ?? [];

  if (items.length === 0) {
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
            d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No timeline data yet</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Browse X.com with the extension active to start collecting data
        </p>
      </div>
    );
  }

  const bins = binByHour(items);
  const maxCount = Math.max(...bins.map((b) => b.count), 1);

  return (
    <div className="h-full flex flex-col p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
          Last 24 Hours
        </span>
        {/* Live indicator */}
        <div className="flex items-center gap-1" title="Auto-refreshing">
          <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[9px] text-[var(--text-muted)] uppercase">live</span>
        </div>
      </div>

      {/* Hover tooltip */}
      <div className="h-4 mb-1">
        {hoveredIndex !== null && (
          <p className="text-[10px] font-mono text-[var(--text-secondary)] text-center">
            {bins[hoveredIndex].hour} — {formatCompact(bins[hoveredIndex].count)} observations
          </p>
        )}
      </div>

      <div className="flex-1 flex items-end gap-px">
        {bins.map((bin, i) => (
          <div
            key={i}
            className="flex-1 flex flex-col items-center justify-end cursor-default"
            onMouseEnter={() => setHoveredIndex(i)}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <div
              className={`w-full rounded-t transition-all min-h-[2px] ${
                bin.isCurrent
                  ? 'bg-[var(--accent-success)]'
                  : hoveredIndex === i
                    ? 'bg-[var(--accent-primary)] opacity-100'
                    : 'bg-[var(--accent-primary)] opacity-70'
              }`}
              style={{ height: `${Math.max((bin.count / maxCount) * 100, 2)}%` }}
            />
            {bin.isCurrent && (
              <div className="w-1 h-1 rounded-full bg-[var(--accent-success)] mt-1" />
            )}
          </div>
        ))}
      </div>
      <div className="flex justify-between mt-2">
        <span className="text-[9px] text-[var(--text-muted)]">24h ago</span>
        <span className="text-[9px] text-[var(--accent-success)] font-semibold">Now</span>
      </div>
    </div>
  );
}
