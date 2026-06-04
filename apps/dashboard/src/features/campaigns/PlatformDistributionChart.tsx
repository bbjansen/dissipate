'use client';

import { useState, useCallback } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Sector } from 'recharts';

const PLATFORM_COLORS: Record<string, string> = {
  x_twitter: '#38bdf8',
  twitter: '#38bdf8',
  facebook: '#3b82f6',
  instagram: '#f472b6',
  youtube: '#ef4444',
  tiktok: '#d946ef',
  reddit: '#fb923c',
  telegram: '#22d3ee',
  bluesky: '#0085ff',
  mastodon: '#818cf8',
  threads: '#9ca3af',
};

const DEFAULT_COLOR = '#6b7280';

interface Props {
  platforms: string[];
}

interface PlatformCount {
  name: string;
  count: number;
  color: string;
}

function renderActiveShape(props: unknown) {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill, payload } = props as {
    cx: number;
    cy: number;
    innerRadius: number;
    outerRadius: number;
    startAngle: number;
    endAngle: number;
    fill: string;
    payload: PlatformCount;
  };

  return (
    <g>
      {/* Center label */}
      <text x={cx} y={cy - 6} textAnchor="middle" fill="#e5e7eb" fontSize={11} fontWeight={600}>
        {payload.name}
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fill="#9ca3af" fontSize={10}>
        {payload.count}
      </text>
      {/* Active sector slightly expanded */}
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius}
        outerRadius={outerRadius + 4}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
      />
    </g>
  );
}

export function PlatformDistributionChart({ platforms }: Props) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const onEnter = useCallback((_: unknown, index: number) => {
    setActiveIndex(index);
  }, []);

  const onLeave = useCallback(() => {
    setActiveIndex(null);
  }, []);

  if (platforms.length === 0) return null;

  const counts = platforms.reduce<Record<string, number>>((acc, p) => {
    const key = p.toLowerCase();
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  const data: PlatformCount[] = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      count,
      color: PLATFORM_COLORS[name] ?? DEFAULT_COLOR,
    }));

  return (
    <div className="h-[120px] w-[120px]">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={30}
            outerRadius={48}
            dataKey="count"
            paddingAngle={2}
            onMouseEnter={onEnter}
            onMouseLeave={onLeave}
            activeIndex={activeIndex ?? undefined}
            activeShape={renderActiveShape}
          >
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color} stroke="transparent" />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
