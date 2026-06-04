'use client';

import { useLlmSummary } from './hooks/use-llm-stats';

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function LlmTokenKpi({ period = '24h' }: { period?: string }) {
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
          Total Tokens
        </p>
        <p className="text-xl font-bold font-mono text-[var(--text-primary)]">
          {fmtTokens(data.total_tokens)}
        </p>
        <p className="text-[10px] text-[var(--text-muted)]">{data.total_calls} calls</p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Input
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-primary)]">
          {fmtTokens(data.total_input_tokens)}
        </p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Output
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-warning)]">
          {fmtTokens(data.total_output_tokens)}
        </p>
      </div>
    </div>
  );
}
