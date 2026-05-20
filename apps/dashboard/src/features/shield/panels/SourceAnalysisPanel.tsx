'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface SourceItem {
  source: string;
  count: number;
}

const SUSPICIOUS_SOURCES = ['api', 'bot', 'automation', 'ifttt', 'zapier', 'buffer'];

export function SourceAnalysisPanel() {
  const { data, isLoading } = useShieldRpc<{ items: SourceItem[] }>('getSourceBreakdown');

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const items = data?.items ?? [];
  const maxCount = Math.max(...items.map(i => i.count), 1);

  return (
    <div className="h-full overflow-y-auto p-4 space-y-3">
      {items.length === 0 ? (
        <div className="flex items-center justify-center h-full text-xs text-[var(--text-muted)]">
          No source data yet
        </div>
      ) : (
        items.map((s) => {
          const isSuspicious = SUSPICIOUS_SOURCES.some(sus => s.source.toLowerCase().includes(sus));
          return (
            <div key={s.source} className="flex items-center gap-3">
              {isSuspicious && <div className="h-2 w-2 rounded-full bg-red-400 shrink-0" />}
              {!isSuspicious && <div className="h-2 w-2 rounded-full bg-[var(--text-muted)] shrink-0" />}
              <span className={`text-xs flex-1 truncate ${isSuspicious ? 'text-red-400 font-semibold' : 'text-[var(--text-secondary)]'}`}>
                {s.source || 'Unknown'}
              </span>
              <div className="h-1.5 w-24 rounded-full bg-[var(--bg-subtle)] overflow-hidden shrink-0">
                <div
                  className={`h-full rounded-full ${isSuspicious ? 'bg-red-400' : 'bg-[var(--accent-primary)]'}`}
                  style={{ width: `${(s.count / maxCount) * 100}%` }}
                />
              </div>
              <span className="text-xs font-mono text-[var(--text-primary)] w-8 text-right shrink-0">{s.count}</span>
            </div>
          );
        })
      )}
    </div>
  );
}
