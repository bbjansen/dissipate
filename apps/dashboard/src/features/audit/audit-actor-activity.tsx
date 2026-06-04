'use client';

import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useAuditFilters } from './audit-filter-context';

interface ActorDatum {
  name: string;
  count: number;
}

function ActorTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ActorDatum }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div
      className="rounded-md border border-border bg-surface-secondary px-3 py-2 shadow-xl"
      style={{ fontSize: 12 }}
    >
      <p className="text-[10px] font-mono text-content-muted mb-0.5 truncate max-w-[200px]">
        {d.name}
      </p>
      <span className="text-xs font-bold font-mono text-accent">{d.count} events</span>
    </div>
  );
}

export function AuditActorActivity() {
  const { entries } = useAuditFilters();

  const chartData = useMemo<ActorDatum[]>(() => {
    if (entries.length === 0) return [];
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const actor = entry.actor_email ?? entry.actor_id ?? 'System';
      counts.set(actor, (counts.get(actor) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({
        name: name.length > 24 ? name.slice(0, 22) + '...' : name,
        count,
      }));
  }, [entries]);

  if (chartData.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-content-muted">
        No actor data available.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
            <XAxis
              dataKey="name"
              tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={false}
              angle={-30}
              textAnchor="end"
              height={50}
              interval={0}
            />
            <YAxis
              tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={false}
              width={30}
              allowDecimals={false}
            />
            <Tooltip content={<ActorTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            <Bar
              dataKey="count"
              fill="#06b6d4"
              fillOpacity={0.7}
              radius={[4, 4, 0, 0]}
              animationDuration={600}
              animationEasing="ease-out"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
