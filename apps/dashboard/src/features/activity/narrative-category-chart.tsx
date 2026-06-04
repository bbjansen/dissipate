'use client';

import { useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import type { ActivityFeedItem } from '@/features/home/hooks/use-stats';

const CATEGORY_COLORS: Record<string, string> = {
  health: '#22c55e',
  election: '#3b82f6',
  economic: '#f59e0b',
  military: '#ef4444',
  technology: '#a855f7',
  climate: '#14b8a6',
  education: '#6366f1',
  justice: '#f97316',
  identity: '#ec4899',
  media: '#0ea5e9',
  governance: '#8b5cf6',
  other: '#6b7280',
};

function label(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

interface Props {
  items: ActivityFeedItem[];
}

export function NarrativeCategoryChart({ items }: Props) {
  const data = useMemo(() => {
    const counts: Record<string, number> = {};

    for (const item of items) {
      const cat = item.narrative_domain ?? 'other';
      counts[cat] = (counts[cat] ?? 0) + 1;
    }

    return Object.entries(counts)
      .map(([name, value]) => ({
        name: label(name),
        value,
        color: CATEGORY_COLORS[name] ?? '#6b7280',
      }))
      .sort((a, b) => b.value - a.value);
  }, [items]);

  if (data.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-xs text-content-muted">No category data</p>
      </div>
    );
  }

  const total = data.reduce((s, d) => s + d.value, 0);

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius="55%"
              outerRadius="80%"
              dataKey="value"
              paddingAngle={2}
              isAnimationActive={false}
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.color} stroke="transparent" />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: '#111827',
                border: '1px solid #374151',
                borderRadius: 8,
                fontSize: 10,
              }}
              itemStyle={{ color: '#d1d5db', fontSize: 10 }}
              formatter={(value: number) => [
                `${value} (${Math.round((value / total) * 100)}%)`,
                '',
              ]}
            />
            <Legend
              verticalAlign="bottom"
              iconSize={8}
              wrapperStyle={{ fontSize: 10, color: '#9ca3af', paddingTop: 4 }}
              formatter={(value: string) => (
                <span className="text-[10px] text-content-secondary">{value}</span>
              )}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
