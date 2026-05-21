'use client';

import { useState } from 'react';
import {
  useRadarWatchlists,
  useRadarEventStats,
  useCreateWatchlistItem,
  useUpdateWatchlistItem,
  useDeleteWatchlistItem,
} from '../hooks/useRadarRpc';
import { WatchlistItemForm } from '../components/WatchlistItemForm';

const TYPE_ICONS: Record<string, string> = {
  hashtag: '#',
  keyword: 'K',
  account: '@',
};

const SEVERITY_STYLES: Record<string, { bg: string; text: string }> = {
  low: { bg: 'bg-[var(--bg-subtle)]', text: 'text-[var(--text-muted)]' },
  medium: { bg: 'bg-amber-500/10', text: 'text-amber-400' },
  high: { bg: 'bg-orange-500/10', text: 'text-orange-400' },
  critical: { bg: 'bg-red-500/10', text: 'text-red-400' },
};

export function RadarWatchlistPanel() {
  const { data: watchlists, isLoading, error } = useRadarWatchlists();
  const { data: stats } = useRadarEventStats();
  const createMutation = useCreateWatchlistItem();
  const updateMutation = useUpdateWatchlistItem();
  const deleteMutation = useDeleteWatchlistItem();
  const [showForm, setShowForm] = useState(false);

  const hitCounts = stats?.by_watchlist_item ?? {};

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
        <svg className="h-8 w-8 text-[var(--accent-danger)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
        </svg>
        <p className="text-xs text-[var(--accent-danger)] text-center">Failed to load watchlists</p>
        <p className="text-[10px] text-[var(--text-muted)] text-center">{error.message}</p>
      </div>
    );
  }

  const items = watchlists ?? [];

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-primary)]">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {items.length} items
        </span>
        <button
          onClick={() => setShowForm(!showForm)}
          className="rounded-md bg-blue-500/10 px-2.5 py-1 text-[10px] font-semibold text-blue-400 hover:bg-blue-500/20 transition-colors"
        >
          {showForm ? 'Cancel' : '+ Add Item'}
        </button>
      </div>

      {/* Add form */}
      {showForm && (
        <div className="px-3 py-2 border-b border-[var(--border-primary)]">
          <WatchlistItemForm
            onSubmit={(data) => {
              createMutation.mutate(data, {
                onSuccess: () => setShowForm(false),
              });
            }}
            onCancel={() => setShowForm(false)}
            isSubmitting={createMutation.isPending}
          />
        </div>
      )}

      {/* List */}
      {items.length === 0 && !showForm ? (
        <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
          <svg className="h-8 w-8 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
          </svg>
          <p className="text-xs text-[var(--text-muted)] text-center">No watchlist items yet</p>
          <p className="text-[10px] text-[var(--text-muted)] text-center max-w-[200px]">
            Add hashtags, keywords, or accounts to monitor
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-primary)]">
          {items.map((item) => {
            const severity = SEVERITY_STYLES[item.min_severity] ?? SEVERITY_STYLES['low']!;

            return (
              <div
                key={item.id}
                className={`px-3 py-2.5 hover:bg-[var(--bg-card-hover)] transition-colors ${
                  !item.enabled ? 'opacity-50' : ''
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  {/* Type badge */}
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-blue-500/10 text-[10px] font-bold text-blue-400">
                    {TYPE_ICONS[item.item_type] ?? '?'}
                  </span>

                  {/* Value */}
                  <span className="text-xs font-mono text-[var(--text-primary)] flex-1 truncate">
                    {item.item_value}
                  </span>

                  {/* Detection count badge */}
                  {(hitCounts[item.id] ?? 0) > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-blue-500/15 px-1.5 text-[9px] font-bold tabular-nums text-blue-400" title={`${hitCounts[item.id]} detections in last 24h`}>
                      {hitCounts[item.id]}
                    </span>
                  )}

                  {/* Severity badge */}
                  <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${severity.bg} ${severity.text}`}>
                    {item.min_severity}
                  </span>

                  {/* Toggle enabled */}
                  <button
                    onClick={() =>
                      updateMutation.mutate({ id: item.id, enabled: !item.enabled })
                    }
                    className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                      item.enabled ? 'bg-blue-500' : 'bg-[var(--bg-subtle)]'
                    }`}
                    title={item.enabled ? 'Disable' : 'Enable'}
                  >
                    <span
                      className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${
                        item.enabled ? 'translate-x-3.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>

                  {/* Delete */}
                  <button
                    onClick={() => {
                      if (window.confirm(`Delete "${item.item_value}"?`)) {
                        deleteMutation.mutate(item.id);
                      }
                    }}
                    className="text-[var(--text-muted)] hover:text-[var(--accent-danger)] transition-colors"
                    title="Delete"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                    </svg>
                  </button>
                </div>

                {/* Meta line */}
                <div className="flex items-center gap-3 ml-7">
                  {item.label && (
                    <span className="text-[10px] text-[var(--text-secondary)]">{item.label}</span>
                  )}
                  {item.track_sentiment && (
                    <span className="text-[9px] text-purple-400 bg-purple-500/10 rounded-full px-1.5 py-0.5">sentiment</span>
                  )}
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {item.volume_threshold}&sigma; threshold
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
