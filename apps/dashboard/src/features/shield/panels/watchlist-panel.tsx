'use client';

import { useShieldRpc } from '../hooks/use-shield-rpc';

interface Account {
  author_id_hash: string;
  platform: string;
  first_seen_at: string;
  last_seen_at: string;
  obs_count: number;
  followers: number | null;
  following: number | null;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatTimeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** Derive a risk level from account heuristics. */
function riskLevel(acc: Account): 'high' | 'medium' | 'low' {
  // New accounts with high activity are high risk
  const ageMs = Date.now() - new Date(acc.first_seen_at).getTime();
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  if (acc.obs_count > 10 && ageDays < 2) return 'high';
  if (acc.obs_count > 5) return 'medium';
  return 'low';
}

const RISK_STYLES = {
  high: { row: 'border-l-2 border-l-red-400/60', bar: 'bg-red-400', text: 'text-red-400' },
  medium: { row: 'border-l-2 border-l-amber-400/60', bar: 'bg-amber-400', text: 'text-amber-400' },
  low: {
    row: 'border-l-2 border-l-transparent',
    bar: 'bg-[var(--accent-primary)]',
    text: 'text-[var(--text-muted)]',
  },
};

export function WatchlistPanel() {
  const { data, isLoading, error } = useShieldRpc<{ items: Account[]; total: number }>(
    'getAccounts',
    { limit: 20 }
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
        <p className="text-xs text-[var(--accent-danger)] text-center">Failed to load watchlist</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const accounts = data?.items ?? [];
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
            d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128H5.228A2 2 0 0 1 3.43 17.07a9.002 9.002 0 0 1 11.354-6.002M16.5 9.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm4.5 4.5a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No accounts tracked yet</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Browse X.com with the extension active to start tracking accounts
        </p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="divide-y divide-[var(--border-primary)]">
        {accounts.map((acc) => {
          const risk = riskLevel(acc);
          const style = RISK_STYLES[risk];
          const barWidth = Math.max((acc.obs_count / maxObs) * 100, 4);

          return (
            <div
              key={acc.author_id_hash}
              className={`px-3 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors ${style.row}`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xs font-mono text-[var(--text-secondary)] truncate flex-1">
                  {acc.author_id_hash.slice(0, 12)}...
                </span>
                <span className="text-[10px] text-[var(--text-muted)] capitalize">
                  {acc.platform}
                </span>
                {risk !== 'low' && (
                  <span className={`text-[9px] font-bold uppercase ${style.text}`}>{risk}</span>
                )}
              </div>

              {/* Activity bar */}
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] text-[var(--text-muted)] w-8 shrink-0">Activity</span>
                <div className="h-1.5 flex-1 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${style.bar}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-[var(--text-primary)] w-8 text-right shrink-0">
                  {formatCompact(acc.obs_count)}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[10px] text-[var(--text-muted)]">
                  Last seen {formatTimeAgo(acc.last_seen_at)}
                </span>
                {acc.followers != null && (
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {formatCompact(acc.followers)} followers
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
