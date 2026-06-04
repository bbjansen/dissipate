'use client';

import { useShieldRpc } from '../hooks/use-shield-rpc';

interface SourceItem {
  source: string;
  count: number;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const SUSPICIOUS_SOURCES = ['api', 'bot', 'automation', 'ifttt', 'zapier', 'buffer'];

function isSuspiciousSource(source: string): boolean {
  return SUSPICIOUS_SOURCES.some((sus) => source.toLowerCase().includes(sus));
}

export function SourceAnalysisPanel() {
  const { data, isLoading, error } = useShieldRpc<{ items: SourceItem[] }>('getSourceBreakdown');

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
          Failed to load source data
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const items = data?.items ?? [];
  const maxCount = Math.max(...items.map((i) => i.count), 1);
  const totalCount = items.reduce((sum, i) => sum + i.count, 0);
  const suspiciousCount = items
    .filter((s) => isSuspiciousSource(s.source))
    .reduce((sum, s) => sum + s.count, 0);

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
            d="M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No source data available</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[220px]">
          X removed the posting source field in 2025. This panel activates when data from platforms
          that still provide source info (Bluesky, Mastodon) is available.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 space-y-3">
      {/* Summary */}
      {suspiciousCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg bg-red-500/[0.05] border border-red-500/20 px-3 py-2">
          <div className="h-2 w-2 rounded-full bg-red-400 shrink-0" />
          <span className="text-[10px] text-red-400 font-semibold">
            {formatCompact(suspiciousCount)} posts (
            {totalCount > 0 ? Math.round((suspiciousCount / totalCount) * 100) : 0}%) from automated
            sources
          </span>
        </div>
      )}

      {/* Source list */}
      {items.map((s) => {
        const suspicious = isSuspiciousSource(s.source);
        const pct = totalCount > 0 ? Math.round((s.count / totalCount) * 100) : 0;
        return (
          <div key={s.source}>
            <div className="flex items-center gap-2 mb-1">
              {suspicious ? (
                <div className="h-2 w-2 rounded-full bg-red-400 shrink-0 animate-pulse" />
              ) : (
                <div className="h-2 w-2 rounded-full bg-[var(--text-muted)] shrink-0" />
              )}
              <span
                className={`text-xs flex-1 truncate ${suspicious ? 'text-red-400 font-bold uppercase' : 'text-[var(--text-secondary)]'}`}
              >
                {s.source || 'Unknown'}
              </span>
              <span className="text-[10px] text-[var(--text-muted)] font-mono">{pct}%</span>
              <span className="text-xs font-mono text-[var(--text-primary)] w-8 text-right shrink-0">
                {formatCompact(s.count)}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${suspicious ? 'bg-red-400' : 'bg-[var(--accent-primary)]'}`}
                style={{ width: `${(s.count / maxCount) * 100}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
