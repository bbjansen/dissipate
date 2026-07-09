'use client';

import { useMemo } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import type { EntityAccount } from './hooks/use-entities';

const PLATFORM_COLORS: Record<string, string> = {
  twitter: '#38bdf8',
  x: '#38bdf8',
  facebook: '#3b82f6',
  instagram: '#f472b6',
  reddit: '#f97316',
  telegram: '#38bdf8',
  tiktok: '#f43f5e',
  youtube: '#ef4444',
  mastodon: '#818cf8',
  threads: '#a1a1aa',
};

function platformColor(platform: string): string {
  return PLATFORM_COLORS[platform.toLowerCase()] ?? '#6b7280';
}

function formatPlatformLabel(platform: string): string {
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

interface PlatformDatum {
  name: string;
  value: number;
  color: string;
}

interface Props {
  accounts: EntityAccount[];
}

export function EntityPlatformBreakdown({ accounts }: Props) {
  const chartData = useMemo<PlatformDatum[]>(() => {
    const counts = new Map<string, number>();
    for (const acct of accounts) {
      const key = acct.platform.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([platform, count]) => ({
        name: formatPlatformLabel(platform),
        value: count,
        color: platformColor(platform),
      }));
  }, [accounts]);

  if (chartData.length === 0) {
    return null;
  }

  // Guard the percentage denominator: an all-zero dataset would otherwise make
  // (value / total) * 100 render "NaN%"/"Infinity%".
  const total = Math.max(
    chartData.reduce((sum, d) => sum + d.value, 0),
    1
  );

  return (
    <div className="h-full w-full">
      <div className="flex items-center gap-4 px-5 py-4">
        <div style={{ width: 140, height: 140 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={38}
                outerRadius={62}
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
                  backgroundColor: '#111827',
                  border: '1px solid #374151',
                  borderRadius: 8,
                  fontSize: 12,
                  color: '#e5e7eb',
                }}
                formatter={(value: number, name: string) => [
                  `${value} account${value !== 1 ? 's' : ''} (${((value / total) * 100).toFixed(0)}%)`,
                  name,
                ]}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="flex-1 space-y-1.5">
          {chartData.map((entry) => (
            <div key={entry.name} className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <span className="flex-1 text-xs text-content">{entry.name}</span>
              <span className="font-mono text-xs font-medium text-content-secondary">
                {entry.value}
              </span>
              <span className="text-[10px] text-content-muted">
                ({((entry.value / total) * 100).toFixed(0)}%)
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
