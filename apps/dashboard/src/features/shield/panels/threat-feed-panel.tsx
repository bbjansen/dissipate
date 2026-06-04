/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useShieldRpc } from '../hooks/use-shield-rpc';

interface Observation {
  id: number;
  platform: string;
  post_id_hash: string;
  author_id_hash: string;
  observed_at: string;
  obs_type: string;
  text_excerpt: string;
  text_length: number;
  likes: number;
  reposts: number;
  replies: number;
  views: number;
  has_url: number;
  has_media: number;
  hashtags_json: string;
}

interface CoActionAlert {
  text_hash: string;
  author_count: number;
  latest: string;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function SeverityBadge({ level }: { level: 'high' | 'medium' | 'low' }) {
  const styles = {
    high: 'bg-red-500/20 text-red-400',
    medium: 'bg-amber-500/20 text-amber-400',
    low: 'bg-gray-500/20 text-[var(--text-muted)]',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${styles[level]}`}
    >
      {level}
    </span>
  );
}

function inferSeverity(obs: Observation, coActionHashes: Set<string>): 'high' | 'medium' | 'low' {
  // Coordination check: if the post hash matches a co-action alert, it is high severity
  if (coActionHashes.has(obs.post_id_hash)) return 'high';
  if (obs.has_url && obs.views > 1000) return 'high';
  if (obs.reposts > 10 || obs.has_media) return 'medium';
  return 'low';
}

function inferType(obs: Observation, coActionHashes: Set<string>): string {
  if (coActionHashes.has(obs.post_id_hash)) return 'Coordinated';
  if (obs.has_url) return 'Link';
  if (obs.obs_type === 'repost') return 'Repost';
  if (obs.reposts > 5) return 'Viral';
  return 'Post';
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

export function ThreatFeedPanel() {
  const {
    data: obsData,
    isLoading,
    error,
  } = useShieldRpc<{ items: Observation[]; total: number }>('getObservations', { limit: 30 });
  const { data: coActions } = useShieldRpc<{ items: CoActionAlert[] }>('getCoActionAlerts');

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
          Failed to load threat feed
        </p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const items = obsData?.items ?? [];
  const alerts = coActions?.items ?? [];
  const coActionHashes = new Set(alerts.map((a) => a.text_hash));
  const totalThreats = items.length + alerts.length;

  if (items.length === 0 && alerts.length === 0) {
    return (
      <div className="h-full flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-primary)] px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[9px] font-bold text-[var(--text-muted)] uppercase">Live</span>
          </div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4">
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
              d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
            />
          </svg>
          <p className="text-xs text-[var(--text-muted)] text-center">No threats detected</p>
          <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
            Browse X.com with the extension active to start collecting data
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-primary)] px-3 py-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-1.5 rounded-full bg-red-400 animate-pulse" />
          <span className="text-[9px] font-bold text-red-400 uppercase tracking-wider">Live</span>
        </div>
        <span className="inline-flex items-center rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--text-secondary)]">
          {formatCompact(totalThreats)}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Co-action alerts at top */}
        {alerts.length > 0 && (
          <div className="border-b border-[var(--border-primary)] p-3 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-red-400">
              Coordinated Activity
            </span>
            {alerts.slice(0, 3).map((a) => (
              <div
                key={a.text_hash}
                className="flex items-center gap-2 rounded-lg bg-red-500/[0.05] border border-red-500/20 px-3 py-2"
              >
                <div className="h-2 w-2 rounded-full bg-red-400 animate-pulse shrink-0" />
                <span className="text-xs text-[var(--text-secondary)] flex-1">
                  {a.author_count} accounts posted identical content
                </span>
                <span className="text-[10px] text-[var(--text-muted)] font-mono">
                  {formatTimeAgo(a.latest)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Observation feed */}
        <div className="divide-y divide-[var(--border-primary)]">
          {items.map((obs) => {
            const severity = inferSeverity(obs, coActionHashes);
            const type = inferType(obs, coActionHashes);
            return (
              <div
                key={obs.id}
                className="px-3 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors"
              >
                <div className="flex items-center gap-2 mb-1">
                  <SeverityBadge level={severity} />
                  <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">
                    {type}
                  </span>
                  <span className="flex-1" />
                  <span className="text-[10px] text-[var(--text-muted)] font-mono">
                    {formatTimeAgo(obs.observed_at)}
                  </span>
                </div>
                {obs.text_excerpt && (
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                    {obs.text_excerpt.length > 200
                      ? `${obs.text_excerpt.slice(0, 200)}...`
                      : obs.text_excerpt}
                  </p>
                )}
                <div className="flex items-center gap-3 mt-1.5">
                  <span className="text-[10px] text-[var(--text-muted)] font-mono">
                    {obs.author_id_hash.slice(0, 10)}...
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {formatCompact(obs.likes)} likes
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {formatCompact(obs.reposts)} reposts
                  </span>
                  {obs.views > 0 && (
                    <span className="text-[10px] text-[var(--text-muted)]">
                      {formatCompact(obs.views)} views
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
