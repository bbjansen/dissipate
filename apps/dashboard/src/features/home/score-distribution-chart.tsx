'use client';

import { useRouter } from 'next/navigation';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
} from 'recharts';
import { useScoreDistribution } from './hooks/use-stats';

// The `bucket` field from mv_score_distribution is a width_bucket(score,0,1,10)
// INDEX (1..11), not a 0-100 score. Map the index to the low edge of its score
// band (bucket 1 -> 0, bucket 2 -> 10, … bucket 11 -> 100) before colouring,
// labelling, or building the account filter — otherwise every bar reads as
// "Minimal" and clicking any bar filters to the same 0.01-0.11 sliver.
function bucketScore(bucket: number): number {
  return (bucket - 1) * 10;
}

function getThreatColor(score: number): string {
  if (score >= 80) return '#ef4444';
  if (score >= 60) return '#f97316';
  if (score >= 40) return '#f59e0b';
  if (score >= 20) return '#3b82f6';
  return '#06b6d4';
}

function getThreatLabel(score: number): string {
  if (score >= 80) return 'Critical';
  if (score >= 60) return 'High';
  if (score >= 40) return 'Medium';
  if (score >= 20) return 'Low';
  return 'Minimal';
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: number;
}) {
  if (!active || !payload?.length || label == null) return null;
  const score = bucketScore(label);
  return (
    <div className="rounded-md border border-border bg-surface-secondary px-3 py-2 shadow-xl">
      <p className="text-[10px] font-mono uppercase tracking-wider text-content-muted">
        Score Range {score}&ndash;{score + 10}
      </p>
      <p className="mt-0.5 text-xs font-bold font-mono" style={{ color: getThreatColor(score) }}>
        {payload[0].value.toLocaleString()} accounts
      </p>
      <p className="text-[10px] text-content-muted">Threat: {getThreatLabel(score)}</p>
    </div>
  );
}

function BarLabel(props: { x?: number; y?: number; width?: number; value?: number }) {
  const { x = 0, y = 0, width = 0, value } = props;
  if (!value || value === 0) return null;
  return (
    <text
      x={x + width / 2}
      y={y - 6}
      fill="#9ca3af"
      fontSize={9}
      fontFamily="monospace"
      textAnchor="middle"
    >
      {value}
    </text>
  );
}

export function ScoreDistributionChart() {
  const { data, isLoading, isError } = useScoreDistribution();
  const router = useRouter();

  function handleBarClick(bucket: number) {
    // bucket is the 1..11 index; its score band is [(bucket-1)/10, bucket/10] on
    // the 0-1 automation scale the /accounts filter expects.
    const minScore = (bucket - 1) / 10;
    const maxScore = bucket / 10;
    router.push(`/accounts?min_automation=${minScore}&max_automation=${maxScore}`);
  }

  const panelHeader = (
    <div className="mb-2 flex items-center justify-end shrink-0">
      <div className="flex items-center gap-3">
        {[
          { color: '#06b6d4', label: 'Minimal' },
          { color: '#f59e0b', label: 'Medium' },
          { color: '#ef4444', label: 'Critical' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-sm" style={{ backgroundColor: color }} />
            <span className="text-[10px] text-content-muted">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex h-full flex-col">
        {panelHeader}
        <div className="min-h-0 flex-1 animate-pulse rounded bg-surface-secondary/50" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex h-full flex-col">
        {panelHeader}
        <p className="text-xs text-red-400 font-mono">
          OFFLINE -- Failed to load score distribution
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {panelHeader}
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data ?? []} margin={{ top: 20, right: 4, bottom: 0, left: -8 }}>
            <defs>
              {(data ?? []).map((entry, i) => {
                const baseColor = getThreatColor(bucketScore(entry.bucket));
                return (
                  <linearGradient
                    key={`grad-${i}`}
                    id={`bar-gradient-${i}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor={baseColor} stopOpacity={1} />
                    <stop offset="100%" stopColor={baseColor} stopOpacity={0.4} />
                  </linearGradient>
                );
              })}
            </defs>
            <XAxis
              dataKey="bucket"
              tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: number) => `${bucketScore(v)}`}
            />
            <YAxis
              tick={{ fill: '#6b7280', fontSize: 9, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={false}
              width={42}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
            <Bar
              dataKey="count"
              radius={[3, 3, 0, 0]}
              maxBarSize={32}
              animationBegin={200}
              animationDuration={1000}
              animationEasing="ease-out"
              className="cursor-pointer"
              onClick={(_data: { bucket: number }) => {
                if (_data?.bucket != null) handleBarClick(_data.bucket);
              }}
            >
              {(data ?? []).map((_entry, i) => (
                <Cell key={`cell-${i}`} fill={`url(#bar-gradient-${i})`} />
              ))}
              <LabelList content={<BarLabel />} dataKey="count" />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
