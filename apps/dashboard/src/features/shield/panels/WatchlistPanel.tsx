'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Account {
  author_id_hash: string;
  platform: string;
  first_seen_at: string;
  last_seen_at: string;
  obs_count: number;
  followers: number | null;
  following: number | null;
}

export function WatchlistPanel() {
  const { data, isLoading } = useShieldRpc<{ items: Account[]; total: number }>('getAccounts', { limit: 20 });

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
      </div>
    );
  }

  const accounts = data?.items ?? [];

  return (
    <div className="h-full overflow-y-auto">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-[var(--bg-secondary)]">
          <tr className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
            <th className="text-left px-3 py-2 font-semibold">Account</th>
            <th className="text-left px-3 py-2 font-semibold">Platform</th>
            <th className="text-right px-3 py-2 font-semibold">Observations</th>
            <th className="text-right px-3 py-2 font-semibold">Last Seen</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-primary)]">
          {accounts.map((acc) => (
            <tr key={acc.author_id_hash} className="hover:bg-[var(--bg-card-hover)] transition-colors">
              <td className="px-3 py-2 font-mono text-[var(--text-secondary)]">
                {acc.author_id_hash.slice(0, 12)}...
              </td>
              <td className="px-3 py-2 text-[var(--text-muted)]">{acc.platform}</td>
              <td className="px-3 py-2 text-right font-mono text-[var(--accent-primary)]">{acc.obs_count}</td>
              <td className="px-3 py-2 text-right text-[var(--text-muted)]">
                {new Date(acc.last_seen_at).toLocaleDateString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {accounts.length === 0 && (
        <div className="flex items-center justify-center py-12 text-xs text-[var(--text-muted)]">
          No accounts tracked yet
        </div>
      )}
    </div>
  );
}
