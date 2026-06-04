'use client';

import { useLlmSummary } from './hooks/use-llm-stats';

export function LlmCacheKpi({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmSummary(period);

  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4 animate-pulse h-20"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-3">
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Cache Hit Rate
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-success)]">
          {data.cache_hit_pct}%
        </p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Avg Latency
        </p>
        <p className="text-xl font-bold font-mono text-[var(--text-primary)]">
          {data.avg_latency_ms}ms
        </p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Errors
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-danger)]">{data.errors}</p>
      </div>
    </div>
  );
}
