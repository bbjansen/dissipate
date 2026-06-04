'use client';

import { useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { useLlmByModel } from './hooks/use-llm-stats';

const COLORS = ['#06b6d4', '#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6'];

export function LlmModelDistribution({ period = '24h' }: { period?: string }) {
  const { data, isLoading } = useLlmByModel(period);

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((d) => ({ name: d.model, value: d.calls }));
  }, [data]);

  if (isLoading) {
    return <div className="h-64 bg-[var(--bg-card)] rounded-lg animate-pulse" />;
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius="55%"
            outerRadius="80%"
          >
            {chartData.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 8,
            }}
          />
          <Legend
            formatter={(v) => (
              <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>{v}</span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
