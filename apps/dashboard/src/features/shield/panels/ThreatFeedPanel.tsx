'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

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

function SeverityBadge({ level }: { level: 'high' | 'medium' | 'low' }) {
  const styles = {
    high: 'bg-red-500/20 text-red-400',
    medium: 'bg-amber-500/20 text-amber-400',
    low: 'bg-gray-500/20 text-[var(--text-muted)]',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${styles[level]}`}>
      {level}
    </span>
  );
}

function inferSeverity(obs: Observation): 'high' | 'medium' | 'low' {
  if (obs.has_url && obs.views > 1000) return 'high';
  if (obs.reposts > 10 || obs.has_media) return 'medium';
  return 'low';
}

function inferType(obs: Observation): string {
  if (obs.has_url) return 'Link';
  if (obs.obs_type === 'repost') return 'Repost';
  if (obs.reposts > 5) return 'Viral';
  return 'Post';
}

export function ThreatFeedPanel() {
  const { data: obsData, isLoading } = useShieldRpc<{ items: Observation[]; total: number }>(
    'getObservations',
    { limit: 30 },
  );
  const { data: coActions } = useShieldRpc<{ items: CoActionAlert[] }>('getCoActionAlerts');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-red-400 border-t-transparent" />
      </div>
    );
  }

  const items = obsData?.items ?? [];
  const alerts = coActions?.items ?? [];

  return (
    <div className="h-full overflow-y-auto">
      {/* Co-action alerts at top */}
      {alerts.length > 0 && (
        <div className="border-b border-[var(--border-primary)] p-3 space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-red-400">Coordinated Activity</span>
          {alerts.slice(0, 3).map((a) => (
            <div key={a.text_hash} className="flex items-center gap-2 rounded-lg bg-red-500/[0.05] border border-red-500/20 px-3 py-2">
              <div className="h-2 w-2 rounded-full bg-red-400 animate-pulse shrink-0" />
              <span className="text-xs text-[var(--text-secondary)] flex-1">
                {a.author_count} accounts posted identical content
              </span>
              <span className="text-[10px] text-[var(--text-muted)] font-mono">
                {new Date(a.latest).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Observation feed */}
      <div className="divide-y divide-[var(--border-primary)]">
        {items.map((obs) => {
          const severity = inferSeverity(obs);
          const type = inferType(obs);
          return (
            <div key={obs.id} className="px-3 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors">
              <div className="flex items-center gap-2 mb-1">
                <SeverityBadge level={severity} />
                <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">{type}</span>
                <span className="flex-1" />
                <span className="text-[10px] text-[var(--text-muted)] font-mono">
                  {new Date(obs.observed_at).toLocaleTimeString()}
                </span>
              </div>
              {obs.text_excerpt && (
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">{obs.text_excerpt}</p>
              )}
              <div className="flex items-center gap-3 mt-1.5">
                <span className="text-[10px] text-[var(--text-muted)] font-mono">{obs.author_id_hash.slice(0, 10)}...</span>
                <span className="text-[10px] text-[var(--text-muted)]">{obs.likes} likes</span>
                <span className="text-[10px] text-[var(--text-muted)]">{obs.reposts} reposts</span>
                {obs.views > 0 && <span className="text-[10px] text-[var(--text-muted)]">{obs.views > 1000 ? `${(obs.views / 1000).toFixed(1)}K` : obs.views} views</span>}
              </div>
            </div>
          );
        })}
        {items.length === 0 && (
          <div className="flex items-center justify-center py-12 text-xs text-[var(--text-muted)]">
            No observations yet — browse X.com to start collecting
          </div>
        )}
      </div>
    </div>
  );
}
