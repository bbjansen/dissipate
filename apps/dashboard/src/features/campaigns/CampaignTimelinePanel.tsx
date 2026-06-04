/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  Brush,
  ResponsiveContainer,
  Legend,
} from 'recharts';

interface TimelinePoint {
  timestamp: string;
  observation_count: number;
  coordination_score: number;
}

interface Props {
  data: TimelinePoint[];
  peakActivity: string | null;
  firstObserved: string;
  lastObserved: string;
  onTimePointClick?: (timestamp: string) => void;
}

function formatTick(ts: string): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${String(d.getHours()).padStart(2, '0')}:00`;
}

function formatTooltipTimestamp(ts: string): string {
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
  payload?: Array<{ value: number; name: string; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length || !label) return null;
  return (
    <div className="rounded-lg border border-border bg-gray-800 px-3 py-2 shadow-xl">
      <p className="mb-1.5 text-xs font-medium text-content-secondary">
        {formatTooltipTimestamp(label)}
      </p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-content-secondary">{entry.name}:</span>
          <span className="font-mono font-medium text-content">
            {entry.name === 'Coord. score'
              ? `${Math.round(entry.value * 100)}%`
              : entry.value.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

export function CampaignTimelinePanel({
  data,
  peakActivity,
  firstObserved,
  lastObserved,
  onTimePointClick,
}: Props) {
  const hasData = data.length > 0;

  return (
    <section aria-label="Activity timeline" className="space-y-0">
      {hasData && (
        <div className="mb-4 flex items-center justify-end">
          <div className="flex items-center gap-3 text-[10px] text-content-muted">
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-3 rounded-full bg-cyan-500" />
              Observations
            </span>
            <span className="flex items-center gap-1">
              <span className="h-0.5 w-3 bg-amber-500" />
              Coordination
            </span>
          </div>
        </div>
      )}

      {hasData ? (
        <ResponsiveContainer width="100%" height={data.length > 5 ? 290 : 240}>
          <ComposedChart
            data={data}
            onClick={(e) => {
              if (e?.activePayload?.[0]?.payload?.timestamp && onTimePointClick) {
                onTimePointClick(e.activePayload[0].payload.timestamp);
              }
            }}
            margin={{ top: 5, right: 5, bottom: 0, left: -10 }}
          >
            <defs>
              <linearGradient id="observationGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="coordGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
              </linearGradient>
            </defs>

            <XAxis
              dataKey="timestamp"
              tick={{ fontSize: 9, fill: '#6b7280' }}
              tickFormatter={formatTick}
              axisLine={{ stroke: '#374151' }}
              tickLine={{ stroke: '#374151' }}
            />
            <YAxis
              yAxisId="left"
              tick={{ fontSize: 9, fill: '#6b7280' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              domain={[0, 1]}
              tick={{ fontSize: 9, fill: '#6b7280' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            />

            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ display: 'none' }} />

            {/* Observation area with gradient fill */}
            <Area
              yAxisId="left"
              type="monotone"
              dataKey="observation_count"
              fill="url(#observationGradient)"
              stroke="#06b6d4"
              strokeWidth={2}
              name="Observations"
              dot={false}
              activeDot={{ r: 4, fill: '#06b6d4', stroke: '#0e1117', strokeWidth: 2 }}
              animationBegin={0}
              animationDuration={1200}
              animationEasing="ease-out"
            />

            {/* Coordination score line */}
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="coordination_score"
              stroke="#f59e0b"
              strokeWidth={2}
              name="Coord. score"
              dot={false}
              activeDot={{ r: 4, fill: '#f59e0b', stroke: '#0e1117', strokeWidth: 2 }}
              animationBegin={400}
              animationDuration={1000}
              animationEasing="ease-out"
            />

            {/* Peak activity highlight zone */}
            {peakActivity &&
              (() => {
                const peakIdx = data.findIndex((d) => d.timestamp === peakActivity);
                if (peakIdx >= 0) {
                  const rangeStart = data[Math.max(0, peakIdx - 1)]?.timestamp ?? peakActivity;
                  const rangeEnd =
                    data[Math.min(data.length - 1, peakIdx + 1)]?.timestamp ?? peakActivity;
                  return (
                    <ReferenceArea
                      yAxisId="left"
                      x1={rangeStart}
                      x2={rangeEnd}
                      fill="#ef4444"
                      fillOpacity={0.06}
                      stroke="#ef4444"
                      strokeOpacity={0.15}
                      strokeDasharray="3 3"
                    />
                  );
                }
                return null;
              })()}

            {/* Annotation markers */}
            {peakActivity && (
              <ReferenceLine
                yAxisId="left"
                x={peakActivity}
                stroke="#ef4444"
                strokeDasharray="4 3"
                label={{
                  value: 'PEAK',
                  fill: '#ef4444',
                  fontSize: 9,
                  fontWeight: 700,
                  position: 'top',
                }}
              />
            )}
            <ReferenceLine
              yAxisId="left"
              x={firstObserved}
              stroke="#22c55e"
              strokeDasharray="4 3"
              label={{
                value: 'FIRST',
                fill: '#22c55e',
                fontSize: 9,
                fontWeight: 700,
                position: 'top',
              }}
            />
            <ReferenceLine
              yAxisId="left"
              x={lastObserved}
              stroke="#6b7280"
              strokeDasharray="4 3"
              label={{
                value: 'LAST',
                fill: '#6b7280',
                fontSize: 9,
                fontWeight: 700,
                position: 'top',
              }}
            />

            {/* Brush for time range selection */}
            {data.length > 5 && (
              <Brush
                dataKey="timestamp"
                height={24}
                stroke="#374151"
                fill="#111827"
                tickFormatter={formatTick}
                travellerWidth={8}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      ) : (
        <div className="flex h-[240px] flex-col items-center justify-center text-center">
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
              d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"
            />
          </svg>
          <p className="text-xs text-content-muted">No timeline data available yet</p>
          <p className="mt-1 text-xs text-content-muted">
            Activity data will populate as observations are collected
          </p>
        </div>
      )}
    </section>
  );
}
