'use client';

import { useShieldRpc } from '../hooks/use-shield-rpc';

interface NarrativeItem {
  category: string;
  count: number;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const CATEGORY_COLORS: Record<string, string> = {
  political: 'bg-red-400',
  health: 'bg-emerald-400',
  financial: 'bg-amber-400',
  technology: 'bg-blue-400',
  conspiracy: 'bg-purple-400',
  social: 'bg-pink-400',
  environment: 'bg-green-400',
  default: 'bg-[var(--accent-primary)]',
};

function getCategoryColor(category: string): string {
  const lower = category.toLowerCase();
  for (const [key, color] of Object.entries(CATEGORY_COLORS)) {
    if (key === 'default') continue;
    if (lower.includes(key)) return color;
  }
  return CATEGORY_COLORS.default;
}

export function NarrativeExposurePanel() {
  const { data, isLoading, error } = useShieldRpc<{ items: NarrativeItem[] }>('getNarratives');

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
        <p className="text-xs text-[var(--accent-danger)] text-center">Failed to load narratives</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const items = data?.items ?? [];
  const maxCount = Math.max(...items.map((i) => i.count), 1);
  const totalCount = items.reduce((sum, i) => sum + i.count, 0);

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
            d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.076-4.076a1.526 1.526 0 0 1 1.037-.443 48.282 48.282 0 0 0 5.68-.494c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No narratives detected yet</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Browse X.com with the extension active to start detecting narrative patterns
        </p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 space-y-3">
      {items.map((n) => {
        const barColor = getCategoryColor(n.category);
        const pct = totalCount > 0 ? Math.round((n.count / totalCount) * 100) : 0;

        return (
          <div key={n.category}>
            <div className="flex items-center gap-2 mb-1">
              <div className={`h-2 w-2 rounded-full shrink-0 ${barColor}`} />
              <span className="text-xs text-[var(--text-secondary)] flex-1 truncate">
                {n.category}
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">{pct}%</span>
              <span className="text-xs font-mono text-[var(--text-primary)] w-8 text-right shrink-0">
                {formatCompact(n.count)}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${barColor}`}
                style={{ width: `${(n.count / maxCount) * 100}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
