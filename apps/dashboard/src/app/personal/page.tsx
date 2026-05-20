'use client';

import { useAuthStore } from '@/shared/stores/auth.store';
import { ConnectXButton } from '@/shared/components/ConnectXButton';
import { apiClient } from '@/shared/api/api.client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';

interface PersonalStats {
  total_observations: number;
  total_accounts: number;
  high_risk_accounts: number;
  campaigns_detected: number;
  top_narratives: { category: string; count: number }[];
  top_suspicious: { pseudonym: string; automation_score: number; coordination_score: number }[];
  sync_status: {
    last_synced_at: string | null;
    backfill_complete: boolean;
    error: string | null;
  };
}

function usePersonalStats() {
  return useQuery<PersonalStats>({
    queryKey: ['personal', 'stats'],
    queryFn: () => apiClient<PersonalStats>('/stats/personal'),
    retry: false,
    staleTime: 60_000,
  });
}

function ConnectPrompt() {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="max-w-lg text-center space-y-8">
        <div className="flex justify-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-blue-500/10 border border-blue-500/20">
            <svg className="h-10 w-10 text-blue-400" viewBox="0 0 24 24" fill="currentColor">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          </div>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Your X Account Analysis</h1>
          <p className="mt-3 text-sm text-[var(--text-secondary)] leading-relaxed max-w-md mx-auto">
            Connect with X to analyze your tweets and timeline. We'll detect bot interactions,
            coordinated campaigns targeting your feed, and narratives being pushed at you.
          </p>
        </div>

        <ConnectXButton size="lg" />

        <div className="pt-2 max-w-sm mx-auto">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-lg font-mono font-bold text-[var(--text-primary)]">7d</p>
              <p className="text-[10px] text-[var(--text-muted)]">Initial analysis</p>
            </div>
            <div>
              <p className="text-lg font-mono font-bold text-[var(--text-primary)]">30m</p>
              <p className="text-[10px] text-[var(--text-muted)]">Auto refresh</p>
            </div>
            <div>
              <p className="text-lg font-mono font-bold text-[var(--text-primary)]">3.2K</p>
              <p className="text-[10px] text-[var(--text-muted)]">Tweets analyzed</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto">
          By connecting, your tweets are processed server-side to detect coordinated manipulation. This is a Tier 2 feature.
        </p>
      </div>
    </div>
  );
}

function SyncingState({ lastSynced, backfillComplete }: { lastSynced: string | null; backfillComplete: boolean }) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-blue-400 border-t-transparent" />
        <div>
          <p className="text-sm font-medium text-[var(--text-primary)]">Analyzing your tweets...</p>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {lastSynced
              ? `Last sync: ${new Date(lastSynced).toLocaleString()}`
              : 'First sync in progress — this may take a few minutes'}
          </p>
          {!backfillComplete && lastSynced && (
            <p className="text-xs text-blue-400 mt-2">Building historical profile — gets richer over time</p>
          )}
        </div>
      </div>
    </div>
  );
}

function PersonalDashboard({ stats }: { stats: PersonalStats }) {
  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">Your X Account Analysis</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {stats.sync_status.last_synced_at
              ? `Last synced: ${new Date(stats.sync_status.last_synced_at).toLocaleString()}`
              : 'Syncing...'}
            {!stats.sync_status.backfill_complete && ' | Building historical profile...'}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-blue-500/10 border border-blue-500/20 px-3 py-1.5">
          <div className="h-2 w-2 rounded-full bg-blue-400 animate-pulse" />
          <span className="text-xs font-medium text-blue-400">Tier 2 — Server Analysis</span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-4 gap-4">
        <KpiCard label="Tweets Analyzed" value={stats.total_observations} color="text-[var(--accent-primary)]" />
        <KpiCard label="Accounts Seen" value={stats.total_accounts} color="text-[var(--text-primary)]" />
        <KpiCard label="High Risk" value={stats.high_risk_accounts} color="text-red-400" />
        <KpiCard label="Campaigns" value={stats.campaigns_detected} color="text-amber-400" />
      </div>

      {/* Top Suspicious Accounts */}
      {stats.top_suspicious.length > 0 && (
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Suspicious Accounts in Your Feed</h3>
          <div className="space-y-2">
            {stats.top_suspicious.map((a) => (
              <div key={a.pseudonym} className="flex items-center justify-between">
                <span className="text-xs font-mono text-[var(--text-secondary)]">{a.pseudonym.slice(0, 12)}...</span>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] text-[var(--text-muted)]">Auto: <span className="text-red-400 font-mono">{a.automation_score.toFixed(2)}</span></span>
                  <span className="text-[10px] text-[var(--text-muted)]">Coord: <span className="text-amber-400 font-mono">{a.coordination_score.toFixed(2)}</span></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Narratives */}
      {stats.top_narratives.length > 0 && (
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Narratives in Your Timeline</h3>
          <div className="space-y-2">
            {stats.top_narratives.map((n) => (
              <div key={n.category} className="flex items-center justify-between">
                <span className="text-xs text-[var(--text-secondary)]">{n.category}</span>
                <span className="text-xs font-mono text-[var(--text-primary)]">{n.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Extension upsell */}
      <Link
        href="/extension"
        className="flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4 transition-colors hover:bg-emerald-500/10"
      >
        <div>
          <p className="text-sm font-medium text-[var(--text-primary)]">Want real-time monitoring?</p>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">Install the extension for on-device analysis with zero rate limits</p>
        </div>
        <svg className="h-4 w-4 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
      </Link>

      {/* Sync error state */}
      {stats.sync_status.error && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4">
          <p className="text-xs text-red-400">
            Sync error: {stats.sync_status.error}. <button className="underline">Reconnect with X</button>
          </p>
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, color }: { label: string; value: number; color: string }) {
  const formatted = value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}M`
    : value >= 1_000 ? `${(value / 1_000).toFixed(1)}K`
    : String(value);

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
      <span className="text-[10px] font-medium tracking-widest text-[var(--text-muted)] uppercase">{label}</span>
      <p className={`mt-2 text-2xl font-mono font-bold ${color}`}>{formatted}</p>
    </div>
  );
}

export default function PersonalPage() {
  const { isAuthenticated, isLoading } = useAuthStore();
  const { data: stats, isLoading: statsLoading } = usePersonalStats();

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) return <ConnectPrompt />;

  if (statsLoading || !stats) {
    return <SyncingState lastSynced={null} backfillComplete={false} />;
  }

  if (stats.total_observations === 0) {
    return <SyncingState lastSynced={stats.sync_status.last_synced_at} backfillComplete={stats.sync_status.backfill_complete} />;
  }

  return <PersonalDashboard stats={stats} />;
}
