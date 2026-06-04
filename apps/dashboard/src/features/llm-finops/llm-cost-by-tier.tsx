'use client';

import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useLlmByTier } from './hooks/use-llm-stats';

export function LlmCostByTier({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmByTier(period);

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((d) => ({
      tier: d.tier,
      real: Number(d.real_cost),
      imputed: Number(d.imputed_cost),
    }));
  }, [data]);

  if (isLoading) {
    return <div className="h-48 bg-[var(--bg-card)] rounded-lg animate-pulse" />;
  }

  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData}>
          <XAxis dataKey="tier" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
          <YAxis
            tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
            tickFormatter={(v) => `$${v}`}
          />
          <Tooltip
            contentStyle={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 8,
            }}
          />
          <Bar dataKey="imputed" fill="var(--text-muted)" name="Imputed" radius={[4, 4, 0, 0]} />
          <Bar dataKey="real" fill="var(--accent-danger)" name="Real" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
