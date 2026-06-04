/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  ScatterChart,
  Scatter,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import type { Account } from './account.types';
import { truncateHash } from './account.types';

interface Props {
  accounts: Account[];
}

interface HeatmapDot {
  id: string;
  pseudonym: string;
  platform: string;
  x: number;
  y: number;
  z: number;
  fill: string;
}

function dotFill(auto: number, coord: number): string {
  const max = Math.max(auto, coord);
  if (max >= 0.8) return '#ef4444';
  if (max >= 0.6) return '#f59e0b';
  if (max >= 0.3) return '#eab308';
  return '#22c55e';
}

function dotSize(observationCount: number): number {
  if (observationCount >= 20) return 120;
  if (observationCount >= 8) return 80;
  if (observationCount >= 3) return 50;
  return 30;
}

interface TooltipPayloadEntry {
  payload?: HeatmapDot;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}

function HeatmapTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  if (!d) return null;

  const max = Math.max(d.x, d.y);
  let riskLabel = 'Low Risk';
  let riskColor = 'text-emerald-400';
  if (max >= 0.8) {
    riskLabel = 'Critical';
    riskColor = 'text-red-400';
  } else if (max >= 0.6) {
    riskLabel = 'High Risk';
    riskColor = 'text-amber-400';
  } else if (max >= 0.3) {
    riskLabel = 'Suspicious';
    riskColor = 'text-yellow-400';
  }

  return (
    <div className="rounded-lg border border-border bg-gray-800 px-4 py-3 text-xs shadow-xl">
      <div className="mb-2 flex items-center justify-between gap-4">
        <p className="font-mono text-xs font-semibold text-content">{d.pseudonym}</p>
        <span className={`text-xs font-bold ${riskColor}`}>{riskLabel}</span>
      </div>
      <div className="space-y-1 text-xs">
        <div className="flex justify-between gap-6">
          <span className="text-content-muted">Platform</span>
          <span className="text-content">{d.platform.replace(/_/g, ' ')}</span>
        </div>
        <div className="flex justify-between gap-6">
          <span className="text-content-muted">Automation</span>
          <span className="font-mono tabular-nums text-red-400">{d.x.toFixed(2)}</span>
        </div>
        <div className="flex justify-between gap-6">
          <span className="text-content-muted">Coordination</span>
          <span className="font-mono tabular-nums text-accent">{d.y.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}

export function ScoreHeatmap({ accounts }: Props) {
  const router = useRouter();

  const data: HeatmapDot[] = useMemo(
    () =>
      accounts.map((a) => ({
        id: a.platform_author_id,
        pseudonym: truncateHash(a.pseudonym ?? a.platform_author_id),
        platform: a.platform,
        x: a.automation_score ?? 0,
        y: a.coordination_score ?? 0,
        z: dotSize(a.observation_count),
        fill: dotFill(a.automation_score ?? 0, a.coordination_score ?? 0),
      })),
    [accounts]
  );

  return (
    <div className="h-full w-full">
      {/* Risk level legend */}
      <div className="mb-2 flex flex-wrap items-center gap-4 px-2 text-[10px] text-content-muted">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
          Low Risk
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-yellow-500" />
          Suspicious
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
          High Risk
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-red-500" />
          Critical
        </span>
      </div>
      <ResponsiveContainer width="100%" height={360}>
        <ScatterChart margin={{ top: 20, right: 20, bottom: 30, left: 10 }}>
          {/* Quadrant background shading */}
          <ReferenceArea x1={0} x2={0.5} y1={0} y2={0.5} fill="#22c55e" fillOpacity={0.03} />
          <ReferenceArea x1={0.5} x2={1} y1={0} y2={0.5} fill="#f59e0b" fillOpacity={0.03} />
          <ReferenceArea x1={0} x2={0.5} y1={0.5} y2={1} fill="#f59e0b" fillOpacity={0.03} />
          <ReferenceArea x1={0.5} x2={1} y1={0.5} y2={1} fill="#ef4444" fillOpacity={0.05} />

          {/* Quadrant divider lines */}
          <ReferenceLine x={0.5} stroke="#374151" strokeDasharray="6 4" />
          <ReferenceLine y={0.5} stroke="#374151" strokeDasharray="6 4" />

          <XAxis
            type="number"
            dataKey="x"
            domain={[0, 1]}
            ticks={[0, 0.25, 0.5, 0.75, 1]}
            name="Automation"
            tick={{ fill: '#6b7280', fontSize: 9 }}
            tickLine={{ stroke: '#374151' }}
            axisLine={{ stroke: '#374151' }}
            label={{
              value: 'Automation Score',
              position: 'bottom',
              fill: '#6b7280',
              fontSize: 9,
              offset: 10,
            }}
          />
          <YAxis
            type="number"
            dataKey="y"
            domain={[0, 1]}
            ticks={[0, 0.25, 0.5, 0.75, 1]}
            name="Coordination"
            tick={{ fill: '#6b7280', fontSize: 9 }}
            tickLine={{ stroke: '#374151' }}
            axisLine={{ stroke: '#374151' }}
            label={{
              value: 'Coordination Score',
              angle: -90,
              position: 'insideLeft',
              fill: '#6b7280',
              fontSize: 9,
              offset: -2,
            }}
          />
          <Tooltip content={<HeatmapTooltip />} cursor={false} />
          <Scatter
            data={data}
            onClick={(dot: HeatmapDot) => {
              if (dot?.id) router.push(`/accounts/${dot.id}`);
            }}
            cursor="pointer"
          >
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.fill} />
            ))}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>

      {/* Quadrant labels */}
      <div className="mt-1 grid grid-cols-2 gap-x-4 px-8 text-center text-[10px]">
        <div className="flex items-center justify-center gap-1 text-amber-600/60">
          <svg className="h-2.5 w-2.5" fill="currentColor" viewBox="0 0 8 8">
            <circle cx="4" cy="4" r="4" />
          </svg>
          Suspicious (High Coord)
        </div>
        <div className="flex items-center justify-center gap-1 text-red-500/60">
          <svg className="h-2.5 w-2.5" fill="currentColor" viewBox="0 0 8 8">
            <circle cx="4" cy="4" r="4" />
          </svg>
          Coordinated (Both High)
        </div>
        <div className="flex items-center justify-center gap-1 text-emerald-500/40">
          <svg className="h-2.5 w-2.5" fill="currentColor" viewBox="0 0 8 8">
            <circle cx="4" cy="4" r="4" />
          </svg>
          Low Risk (Both Low)
        </div>
        <div className="flex items-center justify-center gap-1 text-amber-500/50">
          <svg className="h-2.5 w-2.5" fill="currentColor" viewBox="0 0 8 8">
            <circle cx="4" cy="4" r="4" />
          </svg>
          High Risk (High Auto)
        </div>
      </div>
    </div>
  );
}
