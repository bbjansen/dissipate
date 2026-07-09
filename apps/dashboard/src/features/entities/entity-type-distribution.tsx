'use client';

import { useMemo } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import type { CoOccurrence } from './hooks/use-entities';
import { ENTITY_TYPE_COLORS } from './entity-graph';

interface TypeDatum {
  name: string;
  value: number;
  color: string;
}

function formatTypeLabel(type: string): string {
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

interface Props {
  coOccurrences: CoOccurrence[];
}

export function EntityTypeDistribution({ coOccurrences }: Props) {
  const chartData = useMemo<TypeDatum[]>(() => {
    const counts = new Map<string, number>();
    for (const cooc of coOccurrences) {
      const type = cooc.entity_type ?? 'unknown';
      counts.set(type, (counts.get(type) ?? 0) + cooc.co_occurrence_count);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => ({
        name: formatTypeLabel(type),
        value: count,
        color: ENTITY_TYPE_COLORS[type] ?? '#6b7280',
      }));
  }, [coOccurrences]);

  if (chartData.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <div className="text-center">
          <svg
            className="mx-auto h-8 w-8 text-gray-700 mb-2"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z"
            />
          </svg>
          <p className="text-xs text-content-muted">No co-occurring entity types to display</p>
        </div>
      </div>
    );
  }

  // Guard the percentage denominator: an all-zero dataset would otherwise make
  // (value / total) * 100 render "NaN%"/"Infinity%".
  const total = Math.max(
    chartData.reduce((sum, d) => sum + d.value, 0),
    1
  );

  return (
    <div className="h-full w-full p-4">
      <p className="mb-3 text-[10px] font-medium uppercase tracking-wider text-content-muted">
        Co-occurring Entity Types
      </p>
      <div className="flex items-center gap-4">
        <div style={{ width: 120, height: 120 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={32}
                outerRadius={52}
                paddingAngle={2}
                dataKey="value"
                strokeWidth={0}
              >
                {chartData.map((entry, idx) => (
                  <Cell key={idx} fill={entry.color} fillOpacity={0.9} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1f2937',
                  border: '1px solid #374151',
                  borderRadius: 8,
                  fontSize: 11,
                  color: '#e5e7eb',
                }}
                formatter={(value: number, name: string) => [
                  `${value.toLocaleString()} co-occurrences (${((value / total) * 100).toFixed(0)}%)`,
                  name,
                ]}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="flex-1 space-y-1.5 overflow-hidden">
          {chartData.slice(0, 8).map((entry) => (
            <div key={entry.name} className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <span className="flex-1 truncate text-xs text-content">{entry.name}</span>
              <span className="font-mono text-xs font-medium text-content-secondary">
                {entry.value.toLocaleString()}
              </span>
              <span className="text-[10px] text-content-muted">
                ({((entry.value / total) * 100).toFixed(0)}%)
              </span>
            </div>
          ))}
          {chartData.length > 8 && (
            <p className="text-[10px] text-content-muted">
              +{chartData.length - 8} more type{chartData.length - 8 !== 1 ? 's' : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
