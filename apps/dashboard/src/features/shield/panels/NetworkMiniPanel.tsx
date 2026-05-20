'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Account {
  author_id_hash: string;
  platform: string;
  obs_count: number;
}

export function NetworkMiniPanel() {
  const { data, isLoading } = useShieldRpc<{ items: Account[]; total: number }>('getAccounts', { limit: 10 });

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const accounts = data?.items ?? [];
  const maxObs = Math.max(...accounts.map(a => a.obs_count), 1);

  return (
    <div className="h-full flex flex-col items-center justify-center p-4 gap-3">
      {accounts.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No network data yet</p>
      ) : (
        <>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
            Your Network — {accounts.length} accounts
          </span>
          {/* Simple bubble layout */}
          <div className="flex flex-wrap justify-center gap-2 max-w-xs">
            {accounts.map((acc) => {
              const size = 24 + Math.round((acc.obs_count / maxObs) * 24);
              return (
                <div
                  key={acc.author_id_hash}
                  className="rounded-full bg-[var(--accent-primary)]/20 border border-[var(--accent-primary)]/30 flex items-center justify-center"
                  style={{ width: size, height: size }}
                  title={`${acc.author_id_hash.slice(0, 10)}... — ${acc.obs_count} observations`}
                >
                  <span className="text-[8px] font-mono text-[var(--accent-primary)]">
                    {acc.obs_count}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
