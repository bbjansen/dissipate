'use client';

import { AreaChart, Area, ResponsiveContainer } from 'recharts';

interface Props {
  /** Array of score values over time (0.0-1.0). Renders only if >= 2 points. */
  scores: number[];
}

export function CampaignScoreTrend({ scores }: Props) {
  if (scores.length < 2) return null;

  const first = scores[0];
  const last = scores[scores.length - 1];
  const declining = last <= first;
  const color = declining ? '#22c55e' : '#ef4444';

  const data = scores.map((value, i) => ({ i, value }));

  return (
    <div className="h-[32px] w-[120px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
          <defs>
            <linearGradient id={`sparkGrad-${declining ? 'g' : 'r'}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#sparkGrad-${declining ? 'g' : 'r'})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
