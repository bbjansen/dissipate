'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface NarrativeItem {
  category: string;
  count: number;
}

export function NarrativeExposurePanel() {
  const { data, isLoading } = useShieldRpc<{ items: NarrativeItem[] }>('getNarratives');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-purple-400 border-t-transparent" />
      </div>
    );
  }

  const items = data?.items ?? [];
  const maxCount = Math.max(...items.map(i => i.count), 1);

  return (
    <div className="h-full overflow-y-auto p-4">
      {items.length === 0 ? (
        <div className="flex items-center justify-center h-full text-xs text-[var(--text-muted)]">
          No narratives detected yet
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div key={n.category} className="flex items-center gap-3">
              <span className="text-xs text-[var(--text-secondary)] flex-1 truncate">{n.category}</span>
              <div className="h-1.5 w-32 rounded-full bg-[var(--bg-subtle)] overflow-hidden shrink-0">
                <div
                  className="h-full rounded-full bg-purple-400 transition-all"
                  style={{ width: `${(n.count / maxCount) * 100}%` }}
                />
              </div>
              <span className="text-xs font-mono text-[var(--text-primary)] w-8 text-right shrink-0">{n.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
