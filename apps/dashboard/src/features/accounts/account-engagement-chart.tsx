'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { useMemo, useCallback, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useAccountObservations } from './hooks/use-accounts';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';

// Recharts does not publicly export the Legend payload type, so we define a
// minimal compatible shape for the onClick / formatter callbacks.
interface LegendPayload {
  value?: string;
  dataKey?: string | number | ((obj: unknown) => unknown);
  color?: string;
  inactive?: boolean;
}

interface Props {
  accountId: string;
}

interface DayPoint {
  date: string;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views: number;
}

type MetricKey = 'likes' | 'reposts' | 'replies' | 'quotes' | 'views';

const METRICS: { key: MetricKey; color: string; label: string }[] = [
  { key: 'likes', color: '#ef4444', label: 'Likes' },
  { key: 'reposts', color: '#f97316', label: 'Reposts' },
  { key: 'replies', color: '#3b82f6', label: 'Replies' },
  { key: 'quotes', color: '#8b5cf6', label: 'Quotes' },
  { key: 'views', color: '#10b981', label: 'Views' },
];

interface TooltipPayloadEntry {
  name: string;
  value: number;
  color: string;
  dataKey: string;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadEntry[];
}

function ChartTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-gray-800 px-4 py-3 text-xs shadow-xl">
      <p className="mb-2 text-xs font-semibold text-content-secondary">{label}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: p.color }}
            />
            <span className="text-content-secondary">{p.name}</span>
          </span>
          <span className="font-mono tabular-nums font-semibold" style={{ color: p.color }}>
            {p.value.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

export function AccountEngagementChart({ accountId }: Props) {
  const { data, isLoading, isError, refetch } = useAccountObservations(accountId);
  const [hiddenMetrics, setHiddenMetrics] = useState<Set<MetricKey>>(new Set());

  const chartData = useMemo<DayPoint[]>(() => {
    const observations = data?.items ?? [];
    const buckets: Record<string, DayPoint> = {};

    for (const obs of observations) {
      const day = obs.observed_at.slice(0, 10);
      if (!buckets[day]) {
        buckets[day] = { date: day, likes: 0, reposts: 0, replies: 0, quotes: 0, views: 0 };
      }
      buckets[day].likes += obs.likes ?? 0;
      buckets[day].reposts += obs.reposts ?? 0;
      buckets[day].replies += obs.replies ?? 0;
      buckets[day].quotes += obs.quotes ?? 0;
      buckets[day].views += obs.views ?? 0;
    }

    return Object.values(buckets)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((p) => ({
        ...p,
        date: new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      }));
  }, [data]);

  const handleLegendClick = useCallback((data: LegendPayload) => {
    const raw = data.dataKey;
    if (!raw || typeof raw !== 'string') return;
    const key = raw as MetricKey;
    setHiddenMetrics((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  if (isLoading) {
    return <LoadingSkeleton count={1} className="h-[200px]" />;
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load engagement data.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (chartData.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-content-muted">
        No engagement data for this account.
      </p>
    );
  }

  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
        Engagement Over Time
      </h3>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
          <XAxis
            dataKey="date"
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickLine={false}
            axisLine={{ stroke: '#374151' }}
          />
          <YAxis
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickLine={false}
            axisLine={{ stroke: '#374151' }}
            allowDecimals={false}
          />
          <Tooltip content={<ChartTooltip />} />
          <Legend
            wrapperStyle={{ fontSize: 11, paddingTop: '8px', cursor: 'pointer' }}
            iconType="circle"
            iconSize={8}
            onClick={handleLegendClick as any}
            formatter={(value: string, entry: LegendPayload) => {
              const raw = entry.dataKey;
              const key = typeof raw === 'string' ? (raw as MetricKey) : undefined;
              const dimmed = key ? hiddenMetrics.has(key) : false;
              return (
                <span className="text-content-secondary" style={{ opacity: dimmed ? 0.3 : 1 }}>
                  {value}
                </span>
              );
            }}
          />
          {METRICS.map((m) => (
            <Line
              key={m.key}
              type="monotone"
              dataKey={m.key}
              name={m.label}
              stroke={m.color}
              strokeWidth={1.5}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 1.5, stroke: m.color, fill: '#111827' }}
              hide={hiddenMetrics.has(m.key)}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
