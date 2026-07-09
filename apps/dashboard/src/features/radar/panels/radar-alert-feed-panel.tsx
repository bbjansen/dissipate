'use client';

import { useRadarEvents } from '../hooks/use-radar-rpc';

const SEVERITY_STYLES: Record<string, { border: string; badge: string; text: string }> = {
  critical: {
    border: 'border-l-2 border-l-red-500',
    badge: 'bg-red-500/10 text-red-400',
    text: 'text-red-400',
  },
  high: {
    border: 'border-l-2 border-l-orange-400',
    badge: 'bg-orange-500/10 text-orange-400',
    text: 'text-orange-400',
  },
  medium: {
    border: 'border-l-2 border-l-amber-400',
    badge: 'bg-amber-500/10 text-amber-400',
    text: 'text-amber-400',
  },
  low: {
    border: 'border-l-2 border-l-transparent',
    badge: 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
    text: 'text-[var(--text-muted)]',
  },
};

const ALERT_TYPE_LABELS: Record<string, string> = {
  volume_spike: 'Volume Spike',
  sentiment_shift: 'Sentiment Shift',
  score_update: 'Score Update',
  campaign_detected: 'Campaign Detected',
};

function formatTimeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function RadarAlertFeedPanel() {
  const { data: events, isLoading, error } = useRadarEvents(50);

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
        <p className="text-xs text-[var(--accent-danger)] text-center">Failed to load alert feed</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const items = events?.data ?? [];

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
            d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
          />
        </svg>
        <p className="text-xs text-[var(--text-muted)] text-center">No radar alerts yet</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
          Alerts will appear here when radar detects spikes, sentiment shifts, or campaign matches
        </p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="divide-y divide-[var(--border-primary)]">
        {items.map((event) => {
          const style = SEVERITY_STYLES[event.severity] ?? SEVERITY_STYLES['low']!;
          const typeLabel = ALERT_TYPE_LABELS[event.alert_type] ?? event.alert_type;

          return (
            <div
              key={event.id}
              className={`px-3 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors ${style.border}`}
            >
              {/* Title row */}
              <div className="flex items-center gap-2 mb-1">
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${style.badge}`}
                >
                  {event.severity}
                </span>
                <span className="text-xs font-medium text-[var(--text-primary)] flex-1 truncate">
                  {event.title}
                </span>
                <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                  {formatTimeAgo(event.created_at)}
                </span>
              </div>

              {/* Body */}
              <p className="text-[10px] text-[var(--text-secondary)] leading-relaxed line-clamp-2 mb-1">
                {event.body}
              </p>

              {/* Meta */}
              <div className="flex items-center gap-3">
                <span className="text-[9px] text-[var(--text-muted)] bg-[var(--bg-subtle)] rounded-full px-1.5 py-0.5">
                  {typeLabel}
                </span>
                {event.channel && (
                  <span className="text-[9px] text-[var(--text-muted)]">via {event.channel}</span>
                )}
                {event.delivered_at && (
                  <span className="text-[9px] text-emerald-400">delivered</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
