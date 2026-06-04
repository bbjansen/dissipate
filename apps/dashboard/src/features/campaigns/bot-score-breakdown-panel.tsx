'use client';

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

export interface BotScoreData {
  automation_score: number;
  coordination_score: number;
  posting_regularity: number;
  burst_score: number;
  total_accounts: number;
  high_score_count: number;
}

interface Props {
  data: BotScoreData;
}

interface BarEntry {
  name: string;
  value: number;
  key: string;
}

const SCORE_LABELS: Record<string, string> = {
  automation_score: 'Automation',
  coordination_score: 'Coordination',
  posting_regularity: 'Posting Regularity',
  burst_score: 'Burst Activity',
};

function getBarColor(value: number): string {
  if (value >= 0.7) return '#ef4444';
  if (value >= 0.4) return '#f59e0b';
  return '#22c55e';
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: BarEntry }>;
}) {
  if (!active || !payload?.length) return null;
  const entry = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-gray-800 px-3 py-2 shadow-xl">
      <p className="text-xs font-medium text-content-secondary">{entry.name}</p>
      <p className="mt-0.5 font-mono text-xs font-bold" style={{ color: getBarColor(entry.value) }}>
        {Math.round(entry.value * 100)}%
      </p>
    </div>
  );
}

function ScoreRing({ pct, color }: { pct: number; color: string }) {
  const circumference = 2 * Math.PI * 14;
  const filled = pct * circumference;
  return (
    <svg width="36" height="36" className="shrink-0">
      <circle cx="18" cy="18" r="14" fill="none" stroke="#1f2937" strokeWidth="3" />
      <circle
        cx="18"
        cy="18"
        r="14"
        fill="none"
        stroke={color}
        strokeWidth="3"
        strokeDasharray={`${filled} ${circumference}`}
        strokeLinecap="round"
        transform="rotate(-90 18 18)"
        style={{ transition: 'stroke-dasharray 800ms ease-out' }}
      />
    </svg>
  );
}

export function BotScoreBreakdownPanel({ data }: Props) {
  const bars: BarEntry[] = [
    { name: SCORE_LABELS.automation_score, value: data.automation_score, key: 'automation_score' },
    {
      name: SCORE_LABELS.coordination_score,
      value: data.coordination_score,
      key: 'coordination_score',
    },
    {
      name: SCORE_LABELS.posting_regularity,
      value: data.posting_regularity,
      key: 'posting_regularity',
    },
    { name: SCORE_LABELS.burst_score, value: data.burst_score, key: 'burst_score' },
  ];

  const highPct =
    data.total_accounts > 0 ? Math.round((data.high_score_count / data.total_accounts) * 100) : 0;

  return (
    <section aria-label="Bot score breakdown" className="space-y-5">
      <div className="flex items-center justify-end">
        <span className="rounded-full bg-gray-800 px-2.5 py-0.5 text-xs font-medium text-content-secondary">
          {data.total_accounts} account{data.total_accounts !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Summary stat */}
      <div className="rounded-md bg-gray-800/40 px-4 py-3 flex items-center justify-between">
        <div>
          <p className="text-xs text-content-muted">High-risk accounts (score &gt; 0.7)</p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-content">
            {data.high_score_count}
            <span className="text-xs font-normal text-content-muted">
              {' '}
              of {data.total_accounts}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ScoreRing pct={highPct / 100} color={getBarColor(highPct / 100)} />
          <div className="flex flex-col items-end">
            <span
              className="text-lg font-bold tabular-nums"
              style={{ color: getBarColor(highPct / 100) }}
            >
              {highPct}%
            </span>
            <span className="text-[10px] text-content-muted">above threshold</span>
          </div>
        </div>
      </div>

      {/* Horizontal bar chart */}
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={bars} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
          <XAxis
            type="number"
            domain={[0, 1]}
            tick={{ fontSize: 9, fill: '#6b7280' }}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            axisLine={{ stroke: '#374151' }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            tick={{ fontSize: 9, fill: '#9ca3af' }}
            axisLine={false}
            tickLine={false}
            width={110}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: '#1f293740' }} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}>
            {bars.map((entry) => (
              <Cell key={entry.key} fill={getBarColor(entry.value)} />
            ))}
            <LabelList
              dataKey="value"
              position="right"
              formatter={(v: number) => `${Math.round(v * 100)}%`}
              style={{
                fontSize: 9,
                fontWeight: 600,
                fontFamily: 'ui-monospace, monospace',
                fill: '#d1d5db',
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      {/* Score legend */}
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-2">
        <span className="flex items-center gap-1.5 text-[10px] text-content-muted">
          <span className="h-2 w-2 rounded-sm bg-red-500" />
          High (&ge; 70%)
        </span>
        <span className="flex items-center gap-1.5 text-[10px] text-content-muted">
          <span className="h-2 w-2 rounded-sm bg-amber-500" />
          Medium (40-69%)
        </span>
        <span className="flex items-center gap-1.5 text-[10px] text-content-muted">
          <span className="h-2 w-2 rounded-sm bg-green-500" />
          Low (&lt; 40%)
        </span>
      </div>
    </section>
  );
}
