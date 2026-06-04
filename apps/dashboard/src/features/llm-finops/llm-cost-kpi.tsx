'use client';

import { useLlmSummary } from './hooks/use-llm-stats';

function fmt(n: unknown): string {
  const v = typeof n === 'number' ? n : Number(n) || 0;
  if (v >= 1000) return `$${(v / 1000).toFixed(1)}K`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(4)}`;
}

export function LlmCostKpi({ period = '24h' }: { period?: string }) {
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

  const savingsPct =
    data.imputed_cost_usd > 0 ? ((data.savings_usd / data.imputed_cost_usd) * 100).toFixed(0) : '0';

  return (
    <div className="grid grid-cols-3 gap-3">
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Real Spend
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-danger)]">
          {fmt(data.real_cost_usd)}
        </p>
        <p className="text-[10px] text-[var(--text-muted)]">OpenAI fallback only</p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Imputed Cost
        </p>
        <p className="text-xl font-bold font-mono text-[var(--text-secondary)]">
          {fmt(data.imputed_cost_usd)}
        </p>
        <p className="text-[10px] text-[var(--text-muted)]">At API rates</p>
      </div>
      <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-4">
        <p className="text-[10px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Max Savings
        </p>
        <p className="text-xl font-bold font-mono text-[var(--accent-success)]">
          {fmt(data.savings_usd)}
        </p>
        <p className="text-[10px] text-[var(--accent-success)]">{savingsPct}% saved</p>
      </div>
    </div>
  );
}
