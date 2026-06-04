'use client';

import { useLlmByModel } from './hooks/use-llm-stats';

function fmtCost(n: number): string {
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n > 0) return `$${n.toFixed(4)}`;
  return '$0';
}

export function LlmModelPerformance({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmByModel(period);

  if (isLoading) {
    return <div className="h-48 bg-[var(--bg-card)] rounded-lg animate-pulse" />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-[var(--border-primary)]">
            <th className="text-left py-2 px-2 text-[var(--text-muted)] font-medium">Model</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Calls</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Latency</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Errors</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Real Cost</th>
            <th className="text-right py-2 px-2 text-[var(--text-muted)] font-medium">Imputed</th>
          </tr>
        </thead>
        <tbody>
          {(data || []).map((row) => (
            <tr
              key={`${row.provider}-${row.model}`}
              className="border-b border-[var(--border-primary)]/30 hover:bg-[var(--bg-card-hover)]"
            >
              <td className="py-1.5 px-2 text-[var(--text-primary)] font-mono">{row.provider}</td>
              <td className="py-1.5 px-2 text-right text-[var(--text-secondary)] font-mono">
                {row.calls}
              </td>
              <td className="py-1.5 px-2 text-right text-[var(--text-secondary)] font-mono">
                {row.avg_latency_ms}ms
              </td>
              <td className="py-1.5 px-2 text-right font-mono">
                <span
                  className={
                    row.error_rate_pct > 5
                      ? 'text-[var(--accent-danger)]'
                      : 'text-[var(--text-muted)]'
                  }
                >
                  {row.error_rate_pct}%
                </span>
              </td>
              <td className="py-1.5 px-2 text-right text-[var(--accent-danger)] font-mono">
                {fmtCost(Number(row.real_cost))}
              </td>
              <td className="py-1.5 px-2 text-right text-[var(--text-muted)] font-mono">
                {fmtCost(Number(row.imputed_cost))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
