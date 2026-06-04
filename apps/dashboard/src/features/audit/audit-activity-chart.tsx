'use client';
/* eslint-disable @typescript-eslint/no-unused-vars -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { useMemo } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useAuditFilters } from './audit-filter-context';

interface TimeBucket {
  label: string;
  count: number;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-md border border-border bg-surface-secondary px-3 py-2 shadow-xl"
      style={{ fontSize: 12 }}
    >
      <p className="text-[10px] font-mono uppercase tracking-wider text-content-muted mb-1">
        {label}
      </p>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-sm bg-cyan-400" />
          <span className="text-[10px] text-content-secondary">Events</span>
        </div>
        <span className="text-xs font-bold font-mono text-accent">{payload[0].value}</span>
      </div>
    </div>
  );
}

export function AuditActivityChart() {
  const { entries, dateRange } = useAuditFilters();

  const bucketByHour = dateRange === '1h' || dateRange === '24h' || dateRange === '';
  const useHourBuckets = dateRange === '1h' || dateRange === '24h';

  const timeline = useMemo<TimeBucket[]>(() => {
    if (entries.length === 0) return [];

    if (useHourBuckets) {
      const now = new Date();
      const hours = dateRange === '1h' ? 12 : 24;
      const interval = dateRange === '1h' ? 5 * 60_000 : 3_600_000;
      const buckets: TimeBucket[] = [];
      const bucketCount = dateRange === '1h' ? 12 : hours;

      for (let i = bucketCount - 1; i >= 0; i--) {
        const bucketTime = new Date(now.getTime() - i * interval);
        const key =
          dateRange === '1h'
            ? bucketTime.toISOString().slice(0, 16)
            : bucketTime.toISOString().slice(0, 13);
        const label = bucketTime.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
        buckets.push({ label, count: 0 });

        for (const entry of entries) {
          const created = new Date(entry.created_at);
          const entryKey =
            dateRange === '1h'
              ? created.toISOString().slice(0, 16)
              : created.toISOString().slice(0, 13);
          if (entryKey === key) {
            buckets[buckets.length - 1].count++;
          }
        }
      }
      return buckets;
    }

    // Day buckets for 7d / 30d / all time
    const dayMap = new Map<string, number>();
    for (const entry of entries) {
      const dayKey = entry.created_at.slice(0, 10);
      dayMap.set(dayKey, (dayMap.get(dayKey) ?? 0) + 1);
    }
    return Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, count]) => {
        const d = new Date(day + 'T00:00:00');
        return {
          label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          count,
        };
      });
  }, [entries, dateRange, useHourBuckets]);

  if (timeline.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-content-muted">
        No activity data for the selected range.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={timeline} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <defs>
              <linearGradient id="audit-area-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#06b6d4" stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="label"
              tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={false}
              width={30}
              allowDecimals={false}
            />
            <Tooltip content={<ChartTooltip />} />
            <Area
              type="monotone"
              dataKey="count"
              stroke="#06b6d4"
              strokeWidth={1.5}
              fill="url(#audit-area-grad)"
              animationDuration={600}
              animationEasing="ease-out"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
