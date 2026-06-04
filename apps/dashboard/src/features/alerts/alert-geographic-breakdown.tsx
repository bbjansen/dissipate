/* eslint-disable react-hooks/purity -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { useAlerts, type Alert } from './hooks/use-alerts';

interface GeoBucket {
  region: string;
  count: number;
}

const REGION_COLORS = [
  '#06b6d4', // cyan
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#f97316', // orange
  '#22c55e', // green
  '#eab308', // yellow
  '#ef4444', // red
];

function aggregateByGeography(alerts: Alert[]): GeoBucket[] {
  const counts = new Map<string, number>();

  for (const alert of alerts) {
    // Parse geographic signals from alert body.
    // Alerts generated from observations include "[geo: Region]" markers.
    const geoMatch = alert.body?.match(/\[geo:\s*([^\]]+)\]/g);
    if (geoMatch) {
      for (const m of geoMatch) {
        const region = m
          .replace(/\[geo:\s*/, '')
          .replace(/\]$/, '')
          .trim();
        if (region) {
          counts.set(region, (counts.get(region) ?? 0) + 1);
        }
      }
    }

    // Also check for common geographic keywords when explicit geo markers
    // are not present
    if (!geoMatch && alert.body) {
      const geoPatterns =
        /\b(?:region|country|location|origin):\s*([A-Z][a-zA-Z\s]+?)(?:[,.\];\n]|$)/g;
      let match: RegExpExecArray | null;
      while ((match = geoPatterns.exec(alert.body)) !== null) {
        const region = match[1].trim();
        if (region.length > 1 && region.length < 40) {
          counts.set(region, (counts.get(region) ?? 0) + 1);
        }
      }
    }
  }

  return Array.from(counts.entries())
    .map(([region, count]) => ({ region, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

function GeoTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ value: number; payload: GeoBucket }>;
}) {
  if (!active || !payload?.length) return null;
  const entry = payload[0].payload;
  return (
    <div className="rounded-md border border-border bg-gray-800 px-3 py-2 shadow-xl text-xs">
      <p className="text-[10px] font-mono uppercase tracking-wider text-content-muted mb-1">
        {entry.region}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-content-secondary">Alerts</span>
        <span className="font-mono font-bold text-cyan-400">{entry.count}</span>
      </div>
    </div>
  );
}

export function AlertGeographicBreakdown() {
  const since = useMemo(() => new Date(Date.now() - 7 * 86_400_000).toISOString(), []);
  const { data, isLoading, isError } = useAlerts({
    page: 1,
    limit: 1000,
    since,
  });

  const geoBuckets = useMemo(() => aggregateByGeography(data?.items ?? []), [data]);

  if (isLoading) {
    return (
      <div className="h-full w-full p-4">
        <div className="h-4 w-32 animate-pulse rounded bg-gray-800 mb-4" />
        <div className="h-36 animate-pulse rounded bg-gray-800/50" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="h-full w-full p-4">
        <p className="text-xs text-red-400 font-mono">OFFLINE -- Failed to load geographic data</p>
      </div>
    );
  }

  if (geoBuckets.length === 0) {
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
              d="M20.893 13.393l-1.135-1.135a2.252 2.252 0 01-.421-.585l-1.08-2.16a.414.414 0 00-.663-.107.827.827 0 01-.812.21l-1.273-.363a.89.89 0 00-.738 1.595l.587.39c.59.395.674 1.23.172 1.732l-.2.2c-.212.212-.33.498-.33.796v.41c0 .409-.11.809-.32 1.158l-1.315 2.191a2.11 2.11 0 01-1.81 1.025 1.055 1.055 0 01-1.055-1.055v-1.172c0-.92-.56-1.747-1.414-2.089l-.655-.261a2.25 2.25 0 01-1.383-2.46l.007-.042a2.25 2.25 0 01.29-.787l.09-.15a2.25 2.25 0 012.37-1.048l1.178.236a1.125 1.125 0 001.302-.795l.208-.73a1.125 1.125 0 00-.578-1.315l-.665-.332-.091.091a2.25 2.25 0 01-1.591.659h-.18c-.249 0-.487.1-.662.274a.931.931 0 01-1.458-1.137l1.411-2.353a2.25 2.25 0 00.286-.76m11.928 9.869A9 9 0 008.965 3.525m11.928 9.868A9 9 0 118.965 3.525"
            />
          </svg>
          <p className="text-xs text-content-muted">No geographic data available</p>
          <p className="mt-1 text-[10px] text-gray-700">
            Geographic signals appear when alerts reference location data
          </p>
        </div>
      </div>
    );
  }

  const barHeight = 28;
  const chartHeight = Math.max(140, geoBuckets.length * barHeight + 20);

  return (
    <div className="h-full w-full p-4">
      <p className="mb-3 text-[10px] font-medium uppercase tracking-wider text-content-muted">
        Alert Distribution by Region (7d)
      </p>
      <div style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={geoBuckets}
            layout="vertical"
            margin={{ top: 0, right: 24, bottom: 0, left: 4 }}
          >
            <XAxis
              type="number"
              tick={{ fill: '#6b7280', fontSize: 9 }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
            />
            <YAxis
              type="category"
              dataKey="region"
              width={120}
              tick={{ fill: '#6b7280', fontSize: 9 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<GeoTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
            <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={20}>
              {geoBuckets.map((_, idx) => (
                <Cell
                  key={idx}
                  fill={REGION_COLORS[idx % REGION_COLORS.length]}
                  fillOpacity={0.8}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
