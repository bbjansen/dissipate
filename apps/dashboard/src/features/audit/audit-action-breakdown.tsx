'use client';

import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { useAuditFilters, formatAction, actionHexColor } from './audit-filter-context';

interface ActionDatum {
  name: string;
  action: string;
  count: number;
  color: string;
}

function BreakdownTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ActionDatum }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div
      className="rounded-md border border-border bg-surface-secondary px-3 py-2 shadow-xl"
      style={{ fontSize: 12 }}
    >
      <div className="flex items-center gap-2">
        <span className="inline-block h-2 w-2 rounded-sm" style={{ backgroundColor: d.color }} />
        <span className="text-[10px] text-content-secondary">{d.name}</span>
      </div>
      <span className="text-xs font-bold font-mono text-content">{d.count} events</span>
    </div>
  );
}

export function AuditActionBreakdown() {
  const { entries } = useAuditFilters();

  const chartData = useMemo<ActionDatum[]>(() => {
    if (entries.length === 0) return [];
    const counts = new Map<string, number>();
    for (const entry of entries) {
      counts.set(entry.action, (counts.get(entry.action) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([action, count]) => ({
        name: formatAction(action),
        action,
        count,
        color: actionHexColor(action),
      }));
  }, [entries]);

  if (chartData.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-content-muted">
        No action data available.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 16, bottom: 4, left: 4 }}
          >
            <XAxis
              type="number"
              tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={false}
              width={120}
            />
            <Tooltip content={<BreakdownTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            <Bar
              dataKey="count"
              radius={[0, 4, 4, 0]}
              animationDuration={600}
              animationEasing="ease-out"
            >
              {chartData.map((d, idx) => (
                <Cell key={idx} fill={d.color} fillOpacity={0.8} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
