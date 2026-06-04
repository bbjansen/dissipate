/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceLine,
} from 'recharts';
import type { CampaignDto } from './campaign.types';

interface TimelinePoint {
  timestamp: string;
  observation_count: number;
  coordination_score: number;
}

interface Props {
  campaign: CampaignDto;
  timelineData: TimelinePoint[];
}

interface TrendDataPoint {
  timestamp: string;
  label: string;
  structural: number;
  temporal: number;
  content: number;
  behavioral: number;
  composite: number;
}

const DIMENSION_COLORS = {
  structural: '#3b82f6', // blue
  temporal: '#f59e0b', // amber
  content: '#10b981', // emerald
  behavioral: '#8b5cf6', // violet
  composite: '#94a3b8', // slate (dashed)
} as const;

function formatTickLabel(ts: string): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${String(d.getHours()).padStart(2, '0')}:00`;
}

function formatTooltipTime(ts: string): string {
  return new Date(ts).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number; name: string; color: string; strokeDasharray?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length || !label) return null;
  return (
    <div className="rounded-lg border border-border bg-gray-800 px-4 py-3 shadow-xl">
      <p className="mb-2 text-xs font-medium text-content-secondary">{formatTooltipTime(label)}</p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-content-secondary capitalize">{entry.name}:</span>
          <span className="font-mono font-medium text-content">
            {(entry.value * 100).toFixed(0)}%
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Builds interpolated confidence dimension data over the campaign timeline.
 *
 * Since we don't have historical per-dimension data, we interpolate from 0 at
 * first_activity_at to the current dimension values at the last timeline point.
 * The coordination_score from the timeline provides the composite at each point.
 */
function buildTrendData(campaign: CampaignDto, timelineData: TimelinePoint[]): TrendDataPoint[] {
  if (timelineData.length === 0) return [];

  const structural = campaign.confidence_structural ?? 0;
  const temporal = campaign.confidence_temporal ?? 0;
  const content = campaign.confidence_content ?? 0;
  const behavioral = campaign.confidence_behavioral ?? 0;

  const firstTs = new Date(campaign.first_activity_at).getTime();
  const lastTs = new Date(timelineData[timelineData.length - 1].timestamp).getTime();
  const totalSpan = lastTs - firstTs;

  return timelineData.map((point) => {
    const pointTs = new Date(point.timestamp).getTime();
    // Progress ratio: 0 at start, 1 at end
    const progress = totalSpan > 0 ? Math.max(0, Math.min(1, (pointTs - firstTs) / totalSpan)) : 1;
    // Apply an ease-in curve so early values ramp up gradually
    const eased = progress * progress;

    return {
      timestamp: point.timestamp,
      label: formatTickLabel(point.timestamp),
      structural: parseFloat((structural * eased).toFixed(3)),
      temporal: parseFloat((temporal * eased).toFixed(3)),
      content: parseFloat((content * eased).toFixed(3)),
      behavioral: parseFloat((behavioral * eased).toFixed(3)),
      composite: point.coordination_score,
    };
  });
}

export function ConfidenceTrendChart({ campaign, timelineData }: Props) {
  const trendData = useMemo(() => buildTrendData(campaign, timelineData), [campaign, timelineData]);

  const hasData = trendData.length > 0;

  return (
    <section aria-label="Confidence trend over time" className="space-y-0">
      {hasData && (
        <div className="mb-4 flex items-center justify-end">
          <div className="flex flex-wrap items-center gap-3 text-[10px] text-content-muted">
            <span className="flex items-center gap-1">
              <span
                className="h-0.5 w-3 rounded-full"
                style={{ backgroundColor: DIMENSION_COLORS.structural }}
              />
              Structural
            </span>
            <span className="flex items-center gap-1">
              <span
                className="h-0.5 w-3 rounded-full"
                style={{ backgroundColor: DIMENSION_COLORS.temporal }}
              />
              Temporal
            </span>
            <span className="flex items-center gap-1">
              <span
                className="h-0.5 w-3 rounded-full"
                style={{ backgroundColor: DIMENSION_COLORS.content }}
              />
              Content
            </span>
            <span className="flex items-center gap-1">
              <span
                className="h-0.5 w-3 rounded-full"
                style={{ backgroundColor: DIMENSION_COLORS.behavioral }}
              />
              Behavioral
            </span>
            <span className="flex items-center gap-1">
              <span
                className="h-0.5 w-3 border-b border-dashed"
                style={{ borderColor: DIMENSION_COLORS.composite }}
              />
              Composite
            </span>
          </div>
        </div>
      )}

      {hasData ? (
        <ResponsiveContainer width="100%" height={290}>
          <LineChart data={trendData} margin={{ top: 5, right: 5, bottom: 0, left: -10 }}>
            <XAxis
              dataKey="timestamp"
              tick={{ fontSize: 9, fill: '#6b7280' }}
              tickFormatter={formatTickLabel}
              axisLine={{ stroke: '#374151' }}
              tickLine={{ stroke: '#374151' }}
            />
            <YAxis
              domain={[0, 1]}
              tick={{ fontSize: 9, fill: '#6b7280' }}
              tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ display: 'none' }} />

            {/* 50% reference line */}
            <ReferenceLine y={0.5} stroke="#374151" strokeDasharray="4 4" />

            {/* Dimension lines */}
            <Line
              type="monotone"
              dataKey="structural"
              stroke={DIMENSION_COLORS.structural}
              strokeWidth={2}
              name="Structural"
              dot={false}
              activeDot={{
                r: 3,
                fill: DIMENSION_COLORS.structural,
                stroke: '#0e1117',
                strokeWidth: 2,
              }}
            />
            <Line
              type="monotone"
              dataKey="temporal"
              stroke={DIMENSION_COLORS.temporal}
              strokeWidth={2}
              name="Temporal"
              dot={false}
              activeDot={{
                r: 3,
                fill: DIMENSION_COLORS.temporal,
                stroke: '#0e1117',
                strokeWidth: 2,
              }}
            />
            <Line
              type="monotone"
              dataKey="content"
              stroke={DIMENSION_COLORS.content}
              strokeWidth={2}
              name="Content"
              dot={false}
              activeDot={{
                r: 3,
                fill: DIMENSION_COLORS.content,
                stroke: '#0e1117',
                strokeWidth: 2,
              }}
            />
            <Line
              type="monotone"
              dataKey="behavioral"
              stroke={DIMENSION_COLORS.behavioral}
              strokeWidth={2}
              name="Behavioral"
              dot={false}
              activeDot={{
                r: 3,
                fill: DIMENSION_COLORS.behavioral,
                stroke: '#0e1117',
                strokeWidth: 2,
              }}
            />

            {/* Composite confidence -- thicker dashed */}
            <Line
              type="monotone"
              dataKey="composite"
              stroke={DIMENSION_COLORS.composite}
              strokeWidth={3}
              strokeDasharray="8 4"
              name="Composite"
              dot={false}
              activeDot={{
                r: 4,
                fill: DIMENSION_COLORS.composite,
                stroke: '#0e1117',
                strokeWidth: 2,
              }}
            />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <div className="flex h-[290px] flex-col items-center justify-center text-center">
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
              d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941"
            />
          </svg>
          <p className="text-xs text-content-muted">No confidence trend data available</p>
          <p className="mt-1 text-xs text-content-muted">
            Trend data will populate as the campaign progresses
          </p>
        </div>
      )}

      {/* Current final values summary */}
      {hasData && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {[
            {
              label: 'Structural',
              value: campaign.confidence_structural,
              color: DIMENSION_COLORS.structural,
            },
            {
              label: 'Temporal',
              value: campaign.confidence_temporal,
              color: DIMENSION_COLORS.temporal,
            },
            {
              label: 'Content',
              value: campaign.confidence_content,
              color: DIMENSION_COLORS.content,
            },
            {
              label: 'Behavioral',
              value: campaign.confidence_behavioral,
              color: DIMENSION_COLORS.behavioral,
            },
          ].map((dim) => (
            <div key={dim.label} className="rounded-md bg-white/[0.02] px-3 py-2 text-center">
              <span
                className="block font-mono text-xs font-bold tabular-nums"
                style={{ color: dim.color }}
              >
                {dim.value != null ? `${Math.round(dim.value * 100)}%` : '--'}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-content-muted">
                {dim.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
