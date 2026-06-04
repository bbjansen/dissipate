/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceArea,
  ReferenceLine,
  Label,
} from 'recharts';
import type { Account } from './account.types';
import { PLATFORM_BADGES } from './account.types';

interface Props {
  accounts: Account[];
}

const PLATFORM_SCATTER_COLORS: Record<string, string> = {
  x_twitter: '#38bdf8',
  reddit: '#fb923c',
  facebook: '#60a5fa',
  instagram: '#f472b6',
  telegram: '#22d3ee',
  youtube: '#f87171',
};

const DEFAULT_DOT_COLOR = '#6b7280';

interface ScatterDataPoint {
  automation_score: number;
  coordination_score: number;
  observation_count: number;
  pseudonym: string;
  platform: string;
  platform_author_id: string;
  fill: string;
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ScatterDataPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const badge = PLATFORM_BADGES[d.platform] ?? {
    bg: 'bg-gray-800',
    text: 'text-content',
    dot: 'bg-gray-500',
  };

  return (
    <div className="rounded-lg border border-border bg-gray-800 px-4 py-3 text-xs shadow-xl">
      <p className="mb-1.5 text-xs font-medium text-content">{d.pseudonym}</p>
      <div className="space-y-1 text-xs">
        <div className="flex items-center gap-2">
          <span className={`inline-block h-2 w-2 rounded-full ${badge.dot}`} />
          <span className="text-content-secondary">Platform:</span>
          <span className="text-content">{d.platform.replace(/_/g, ' ')}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-red-400" />
          <span className="text-content-secondary">Automation:</span>
          <span className="font-mono tabular-nums font-medium text-red-300">
            {(d.automation_score * 100).toFixed(0)}%
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-cyan-400" />
          <span className="text-content-secondary">Coordination:</span>
          <span className="font-mono tabular-nums font-medium text-cyan-300">
            {(d.coordination_score * 100).toFixed(0)}%
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-gray-500" />
          <span className="text-content-secondary">Observations:</span>
          <span className="font-mono tabular-nums text-content">
            {d.observation_count.toLocaleString()}
          </span>
        </div>
      </div>
    </div>
  );
}

export function AccountScatterPlot({ accounts }: Props) {
  const router = useRouter();

  const data = useMemo<ScatterDataPoint[]>(
    () =>
      accounts.map((a) => ({
        automation_score: a.automation_score ?? 0,
        coordination_score: a.coordination_score ?? 0,
        observation_count: Math.max(a.observation_count ?? 1, 1),
        pseudonym: a.pseudonym ?? a.platform_author_id,
        platform: a.platform,
        platform_author_id: a.platform_author_id,
        fill: PLATFORM_SCATTER_COLORS[a.platform] ?? DEFAULT_DOT_COLOR,
      })),
    [accounts]
  );

  // Group by platform for colored series
  const platformGroups = useMemo(() => {
    const groups: Record<string, ScatterDataPoint[]> = {};
    for (const d of data) {
      const key = d.platform;
      if (!groups[key]) groups[key] = [];
      groups[key].push(d);
    }
    return groups;
  }, [data]);

  const handleClick = useCallback(
    (dataPoint: ScatterDataPoint) => {
      if (dataPoint?.platform_author_id) {
        router.push(`/accounts/${dataPoint.platform_author_id}`);
      }
    },
    [router]
  );

  const maxObservations = useMemo(
    () => Math.max(...data.map((d) => d.observation_count), 1),
    [data]
  );

  if (accounts.length === 0) {
    return (
      <div className="flex h-[400px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center">
        <svg
          className="mb-2 h-8 w-8 text-gray-700"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5"
          />
        </svg>
        <p className="text-xs text-content-muted">No account data to display</p>
      </div>
    );
  }

  return (
    <section aria-label="Account risk scatter plot" className="h-full w-full">
      {/* Platform legend */}
      <div className="mb-2 flex flex-wrap items-center gap-3 px-2 text-[10px] text-content-muted">
        {Object.entries(platformGroups).map(([platform, points]) => (
          <span key={platform} className="flex items-center gap-1">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: PLATFORM_SCATTER_COLORS[platform] ?? DEFAULT_DOT_COLOR }}
            />
            {platform.replace(/_/g, ' ')} ({points.length})
          </span>
        ))}
      </div>

      <ResponsiveContainer width="100%" height={420}>
        <ScatterChart margin={{ top: 20, right: 20, bottom: 30, left: 10 }}>
          <XAxis
            type="number"
            dataKey="automation_score"
            domain={[0, 1]}
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            axisLine={{ stroke: '#374151' }}
            tickLine={{ stroke: '#374151' }}
          >
            <Label
              value="Automation Score"
              position="bottom"
              offset={10}
              style={{ fontSize: 9, fill: '#6b7280' }}
            />
          </XAxis>
          <YAxis
            type="number"
            dataKey="coordination_score"
            domain={[0, 1]}
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            axisLine={{ stroke: '#374151' }}
            tickLine={{ stroke: '#374151' }}
          >
            <Label
              value="Coordination Score"
              angle={-90}
              position="left"
              offset={-5}
              style={{ fontSize: 9, fill: '#6b7280' }}
            />
          </YAxis>
          <ZAxis
            type="number"
            dataKey="observation_count"
            range={[40, 400]}
            domain={[1, maxObservations]}
          />
          <Tooltip
            content={<CustomTooltip />}
            cursor={{ strokeDasharray: '3 3', stroke: '#374151' }}
          />

          {/* Quadrant reference areas */}
          <ReferenceArea x1={0} x2={0.5} y1={0} y2={0.5} fill="#22c55e" fillOpacity={0.03} />
          <ReferenceArea x1={0.5} x2={1} y1={0} y2={0.5} fill="#f59e0b" fillOpacity={0.03} />
          <ReferenceArea x1={0} x2={0.5} y1={0.5} y2={1} fill="#3b82f6" fillOpacity={0.03} />
          <ReferenceArea x1={0.5} x2={1} y1={0.5} y2={1} fill="#ef4444" fillOpacity={0.05} />

          {/* Quadrant dividers */}
          <ReferenceLine x={0.5} stroke="#374151" strokeDasharray="4 4" />
          <ReferenceLine y={0.5} stroke="#374151" strokeDasharray="4 4" />

          {/* Quadrant labels */}
          <ReferenceArea
            x1={0.02}
            x2={0.22}
            y1={0.02}
            y2={0.08}
            fill="transparent"
            label={{ value: 'Low Risk', fill: '#22c55e', fontSize: 9, fontWeight: 600 }}
          />
          <ReferenceArea
            x1={0.6}
            x2={0.85}
            y1={0.02}
            y2={0.08}
            fill="transparent"
            label={{ value: 'Automated', fill: '#f59e0b', fontSize: 9, fontWeight: 600 }}
          />
          <ReferenceArea
            x1={0.02}
            x2={0.25}
            y1={0.92}
            y2={0.98}
            fill="transparent"
            label={{ value: 'Coordinated', fill: '#3b82f6', fontSize: 9, fontWeight: 600 }}
          />
          <ReferenceArea
            x1={0.6}
            x2={0.88}
            y1={0.92}
            y2={0.98}
            fill="transparent"
            label={{ value: 'Bot Network', fill: '#ef4444', fontSize: 9, fontWeight: 600 }}
          />

          {/* Render a Scatter series per platform for proper coloring */}
          {Object.entries(platformGroups).map(([platform, points]) => (
            <Scatter
              key={platform}
              name={platform}
              data={points}
              fill={PLATFORM_SCATTER_COLORS[platform] ?? DEFAULT_DOT_COLOR}
              fillOpacity={0.7}
              strokeWidth={0}
              cursor="pointer"
              onClick={(entry: ScatterDataPoint) => handleClick(entry)}
            />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    </section>
  );
}
