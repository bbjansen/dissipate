'use client';

import { useShieldRpc } from '../hooks/useShieldRpc';

interface Observation {
  observed_at: string;
}

function binByHour(items: Observation[]): { hour: string; count: number }[] {
  const bins: Record<string, number> = {};
  // Initialize 24 bins
  for (let i = 0; i < 24; i++) {
    const d = new Date(Date.now() - (23 - i) * 60 * 60 * 1000);
    const key = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    bins[key] = 0;
  }

  for (const item of items) {
    const d = new Date(item.observed_at);
    const key = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (key in bins) bins[key]++;
  }

  return Object.entries(bins).map(([hour, count]) => ({ hour, count }));
}

export function ObservationTimelinePanel() {
  const { data, isLoading } = useShieldRpc<{ items: Observation[]; total: number }>(
    'getObservations',
    { limit: 500 },
  );

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent-primary)] border-t-transparent" />
      </div>
    );
  }

  const items = data?.items ?? [];
  const bins = binByHour(items);
  const maxCount = Math.max(...bins.map(b => b.count), 1);

  return (
    <div className="h-full flex flex-col p-4">
      <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)] mb-3">Last 24 Hours</span>
      <div className="flex-1 flex items-end gap-px">
        {bins.map((bin, i) => (
          <div key={i} className="flex-1 flex flex-col items-center justify-end" title={`${bin.hour}: ${bin.count}`}>
            <div
              className="w-full rounded-t bg-[var(--accent-primary)] transition-all min-h-[2px]"
              style={{ height: `${Math.max((bin.count / maxCount) * 100, 2)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between mt-2">
        <span className="text-[9px] text-[var(--text-muted)]">24h ago</span>
        <span className="text-[9px] text-[var(--text-muted)]">Now</span>
      </div>
    </div>
  );
}
