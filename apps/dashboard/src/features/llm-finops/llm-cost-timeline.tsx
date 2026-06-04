'use client';

import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useLlmTimeseries } from './hooks/use-llm-stats';

export function LlmCostTimeline({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmTimeseries(period);

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((d) => ({
      time: new Date(d.bucket).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        ...(period === '24h' ? { hour: '2-digit', minute: '2-digit' } : {}),
      }),
      real: Number(d.real_cost),
      imputed: Number(d.imputed_cost),
    }));
  }, [data, period]);

  if (isLoading) {
    return <div className="h-64 bg-[var(--bg-card)] rounded-lg animate-pulse" />;
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData}>
          <XAxis dataKey="time" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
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
            labelStyle={{ color: 'var(--text-primary)' }}
            formatter={(v: number) => [`$${v.toFixed(4)}`, '']}
          />
          <Legend />
          <Line
            type="monotone"
            dataKey="imputed"
            stroke="var(--text-muted)"
            strokeWidth={1.5}
            dot={false}
            name="Imputed"
          />
          <Line
            type="monotone"
            dataKey="real"
            stroke="var(--accent-danger)"
            strokeWidth={2}
            dot={false}
            name="Real Spend"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
