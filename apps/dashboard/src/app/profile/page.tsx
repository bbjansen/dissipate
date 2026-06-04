'use client';

import { useAuthStore } from '@/shared/stores/auth.store';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function MetricCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-3">
      <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">
        {label}
      </span>
      <p className="mt-1 text-lg font-mono font-semibold text-[var(--text-primary)]">
        {formatCompact(value)}
      </p>
    </div>
  );
}

export default function ProfilePage() {
  const { user, isAuthenticated, isLoading, logout } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/');
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !user) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <div className="flex items-center gap-5">
        {user.x_avatar_url && (
          <img
            src={user.x_avatar_url}
            alt=""
            className="h-16 w-16 rounded-full border-2 border-[var(--border-primary)]"
          />
        )}
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            {user.x_display_name ?? user.x_handle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">@{user.x_handle}</p>
          {user.x_verified && (
            <span className="mt-1 inline-flex items-center rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-400">
              Verified
            </span>
          )}
        </div>
      </div>

      {user.x_bio && <p className="mt-4 text-sm text-[var(--text-secondary)]">{user.x_bio}</p>}

      <div className="mt-6 grid grid-cols-3 gap-4">
        <MetricCard label="Followers" value={user.x_followers_count ?? 0} />
        <MetricCard label="Following" value={user.x_following_count ?? 0} />
        <MetricCard label="Tweets" value={user.x_tweet_count ?? 0} />
      </div>

      <div className="mt-8 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Collector Status</h2>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <div>
            <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">
              Tier
            </span>
            <p className="mt-1 text-sm font-mono text-[var(--text-primary)]">
              {user.collector_tier === 0 ? 'No Extension' : `Tier ${user.collector_tier}`}
            </p>
          </div>
          <div>
            <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">
              Token Balance
            </span>
            <p className="mt-1 text-sm font-mono text-[var(--accent-primary)]">
              {user.token_balance}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8 flex gap-3">
        <button
          type="button"
          onClick={logout}
          className="rounded-lg border border-[var(--border-primary)] px-4 py-2 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-card-hover)]"
        >
          Disconnect
        </button>
      </div>
    </div>
  );
}
