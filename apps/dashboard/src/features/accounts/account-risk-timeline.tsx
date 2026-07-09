/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo } from 'react';
import {
  ComposedChart,
  Area,
  Scatter,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useAccountScoreHistory, useAccountObservations } from './hooks/use-accounts';
import { AccountEmptyState } from './account-empty-state';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';

interface Props {
  accountId: string;
}

interface TimelinePoint {
  date: string;
  timestamp: number;
  automation_score?: number;
  coordination_score?: number;
  observation?: number;
  obsCategory?: string;
  obsType?: string;
}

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

interface TooltipPayloadEntry {
  name: string;
  value: number;
  color: string;
  payload: TimelinePoint;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadEntry[];
}

function ChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-gray-800 px-4 py-3 text-xs shadow-xl">
      <p className="mb-2 text-xs font-semibold text-content-secondary">{point.date}</p>
      {point.automation_score != null && (
        <div className="flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500" />
            <span className="text-content-secondary">Automation</span>
          </span>
          <span className="font-mono tabular-nums font-semibold text-red-400">
            {point.automation_score.toFixed(3)}
          </span>
        </div>
      )}
      {point.coordination_score != null && (
        <div className="flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-cyan-500" />
            <span className="text-content-secondary">Coordination</span>
          </span>
          <span className="font-mono tabular-nums font-semibold text-cyan-400">
            {point.coordination_score.toFixed(3)}
          </span>
        </div>
      )}
      {point.obsCategory && (
        <div className="mt-1 flex items-center gap-1.5 border-t border-border pt-1 text-xs">
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: CATEGORY_COLORS[point.obsCategory] ?? '#6b7280' }}
          />
          <span className="text-content-secondary">
            {point.obsType?.replace(/_/g, ' ') ?? 'Observation'}
          </span>
          <span className="text-content-muted">{point.obsCategory.replace(/_/g, ' ')}</span>
        </div>
      )}
    </div>
  );
}

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: TimelinePoint;
}

function ObservationDot({ cx, cy, payload }: DotProps) {
  if (cx == null || cy == null || !payload?.obsCategory) return null;
  const color = CATEGORY_COLORS[payload.obsCategory] ?? '#6b7280';
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4}
      fill={color}
      fillOpacity={0.8}
      stroke={color}
      strokeWidth={1}
      strokeOpacity={0.4}
    />
  );
}

export function AccountRiskTimeline({ accountId }: Props) {
  const {
    data: snapshots,
    isLoading: scoresLoading,
    isError: scoresError,
  } = useAccountScoreHistory(accountId);
  const {
    data: obsData,
    isLoading: obsLoading,
    isError: obsError,
    refetch,
  } = useAccountObservations(accountId);

  const isLoading = scoresLoading || obsLoading;
  const isError = scoresError || obsError;

  const { scorePoints, observationPoints } = useMemo(() => {
    const scoreList = snapshots ?? [];
    const obsList = obsData?.items ?? [];

    const sp: TimelinePoint[] = scoreList
      .map((s) => {
        const d = new Date(s.computed_at);
        return {
          date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          timestamp: d.getTime(),
          automation_score: s.automation_score,
          coordination_score: s.coordination_score,
        };
      })
      .sort((a, b) => a.timestamp - b.timestamp);

    const op: TimelinePoint[] = obsList
      .map((obs) => {
        const d = new Date(obs.observed_at);
        return {
          date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          timestamp: d.getTime(),
          observation: 0.5,
          obsCategory: obs.narrative_domain ?? 'other',
          obsType: obs.obs_type,
        };
      })
      .sort((a, b) => a.timestamp - b.timestamp);

    return { scorePoints: sp, observationPoints: op };
  }, [snapshots, obsData]);

  // Merge into a single sorted timeline for the x-axis
  const chartData = useMemo(() => {
    const allPoints = [...scorePoints, ...observationPoints];
    allPoints.sort((a, b) => a.timestamp - b.timestamp);
    return allPoints;
  }, [scorePoints, observationPoints]);

  if (isLoading) {
    return <LoadingSkeleton count={1} className="h-[200px]" />;
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load risk timeline data.</p>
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
      <AccountEmptyState
        feature="the risk timeline"
        connectedEmptyMessage="No risk timeline data for this account."
      />
    );
  }

  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
        Risk Timeline
      </h3>
      <ResponsiveContainer width="100%" height={200}>
        <ComposedChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
          <defs>
            <linearGradient id="riskAutoGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2} />
              <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="riskCoordGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.2} />
              <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="date"
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickLine={false}
            axisLine={{ stroke: '#374151' }}
          />
          <YAxis
            domain={[0, 1]}
            ticks={[0, 0.25, 0.5, 0.75, 1]}
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickLine={false}
            axisLine={{ stroke: '#374151' }}
          />
          <Tooltip content={<ChartTooltip />} />
          <Legend
            wrapperStyle={{ fontSize: 11, paddingTop: '8px' }}
            iconType="circle"
            iconSize={8}
            formatter={(value: string) => <span className="text-content-secondary">{value}</span>}
          />
          <Area
            type="monotone"
            dataKey="automation_score"
            name="Automation"
            stroke="#ef4444"
            strokeWidth={1.5}
            fill="url(#riskAutoGradient)"
            dot={false}
            connectNulls
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="coordination_score"
            name="Coordination"
            stroke="#06b6d4"
            strokeWidth={1.5}
            fill="url(#riskCoordGradient)"
            dot={false}
            connectNulls
            isAnimationActive={false}
          />
          <Scatter
            dataKey="observation"
            name="Observations"
            shape={<ObservationDot />}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      {/* Category legend */}
      <div className="mt-2 flex flex-wrap gap-2 border-t border-border pt-2">
        {Object.entries(CATEGORY_COLORS).map(([cat, color]) => (
          <span key={cat} className="flex items-center gap-1 text-[9px] text-content-muted">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: color }}
            />
            {cat.replace(/_/g, ' ')}
          </span>
        ))}
      </div>
    </div>
  );
}
