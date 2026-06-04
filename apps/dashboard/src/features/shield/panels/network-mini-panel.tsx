'use client';

import { useShieldRpc } from '../hooks/use-shield-rpc';

interface Account {
  author_id_hash: string;
  platform: string;
  obs_count: number;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/** Risk color based on observation count relative to the max. */
function riskColor(obsCount: number, maxObs: number): { bg: string; border: string; text: string } {
  const ratio = obsCount / maxObs;
  if (ratio >= 0.7)
    return { bg: 'bg-red-400/20', border: 'border-red-400/40', text: 'text-red-400' };
  if (ratio >= 0.4)
    return { bg: 'bg-amber-400/20', border: 'border-amber-400/40', text: 'text-amber-400' };
  return { bg: 'bg-emerald-400/20', border: 'border-emerald-400/40', text: 'text-emerald-400' };
}

export function NetworkMiniPanel() {
  const { data, isLoading, error } = useShieldRpc<{ items: Account[]; total: number }>(
    'getAccounts',
    { limit: 10 }
  );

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
          Failed to load network data
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const accounts = data?.items ?? [];
  const totalCount = data?.total ?? accounts.length;
  const maxObs = Math.max(...accounts.map((a) => a.obs_count), 1);

  if (accounts.length === 0) {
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
            d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No network data yet</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Browse X.com with the extension active to start mapping your network
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-3">
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
          Your Network
        </span>
        <span className="inline-flex items-center rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--text-secondary)]">
          {formatCompact(totalCount)}
        </span>
      </div>

      {/* Risk legend */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1">
          <div className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="text-[9px] text-[var(--text-muted)]">Safe</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="h-2 w-2 rounded-full bg-amber-400" />
          <span className="text-[9px] text-[var(--text-muted)]">Medium</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="h-2 w-2 rounded-full bg-red-400" />
          <span className="text-[9px] text-[var(--text-muted)]">High</span>
        </div>
      </div>

      {/* Bubble layout */}
      <div className="flex flex-wrap justify-center gap-2 max-w-xs">
        {accounts.map((acc) => {
          const size = 24 + Math.round((acc.obs_count / maxObs) * 24);
          const color = riskColor(acc.obs_count, maxObs);
          return (
            <div
              key={acc.author_id_hash}
              className={`rounded-full ${color.bg} border ${color.border} flex items-center justify-center transition-transform hover:scale-110`}
              style={{ width: size, height: size }}
              title={`${acc.author_id_hash.slice(0, 10)}... — ${acc.obs_count} observations (${acc.platform})`}
            >
              <span className={`text-[8px] font-mono ${color.text}`}>{acc.obs_count}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
