/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo } from 'react';
import clsx from 'clsx';
import { useOverviewStats, useThroughput, type OverviewStats } from './hooks/use-stats';

// ---------------------------------------------------------------------------
// Mini sparkline — pure SVG, no Recharts overhead
// ---------------------------------------------------------------------------

function Sparkline({
  data,
  color,
  height = 24,
  width = 64,
}: {
  data: number[];
  color: string;
  height?: number;
  width?: number;
}) {
  if (data.length < 2) return null;

  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const padding = 2;

  const points = data
    .map((v, i) => {
      const x = padding + (i / (data.length - 1)) * (width - 2 * padding);
      const y = height - padding - ((v - min) / range) * (height - 2 * padding);
      return `${x},${y}`;
    })
    .join(' ');

  // Area fill path
  const firstX = padding;
  const lastX = padding + ((data.length - 1) / (data.length - 1)) * (width - 2 * padding);
  const areaPath = `M${firstX},${height} L${points
    .split(' ')
    .map((p) => p)
    .join(' L')} L${lastX},${height} Z`;

  return (
    <svg width={width} height={height} className="shrink-0">
      <defs>
        <linearGradient id={`spark-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.2} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#spark-${color.replace('#', '')})`} />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Delta indicator
// ---------------------------------------------------------------------------

function DeltaIndicator({ current, previous }: { current: number; previous: number }) {
  if (previous === 0) return null;
  const delta = ((current - previous) / previous) * 100;
  const isUp = delta > 0;
  const isNeutral = Math.abs(delta) < 1;

  if (isNeutral) {
    return <span className="text-[10px] font-mono text-content-muted">--</span>;
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-0.5 text-[10px] font-mono font-medium',
        isUp ? 'text-red-400' : 'text-emerald-400'
      )}
    >
      <svg
        className="h-2.5 w-2.5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={3}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d={isUp ? 'M4.5 19.5l15-15' : 'M4.5 4.5l15 15'}
        />
      </svg>
      {Math.abs(delta).toFixed(0)}%
    </span>
  );
}

// ---------------------------------------------------------------------------
// Card definitions
// ---------------------------------------------------------------------------

interface KpiCardDef {
  label: string;
  key: keyof OverviewStats;
  accentHex: string;
  accentClass: string;
  criticalThreshold?: number;
  icon: string;
}

const CARDS: KpiCardDef[] = [
  {
    label: 'Observations',
    key: 'observations',
    accentHex: '#06b6d4',
    accentClass: 'text-cyan-400',
    icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
  },
  {
    label: 'Accounts',
    key: 'accounts',
    accentHex: '#3b82f6',
    accentClass: 'text-blue-400',
    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  },
  {
    label: 'Edges',
    key: 'edges',
    accentHex: '#8b5cf6',
    accentClass: 'text-violet-400',
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
  },
  {
    label: 'Alerts (24h)',
    key: 'alerts_24h',
    accentHex: '#f59e0b',
    accentClass: 'text-amber-400',
    criticalThreshold: 50,
    icon: 'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0',
  },
  {
    label: 'Campaigns',
    key: 'open_campaigns',
    accentHex: '#ef4444',
    accentClass: 'text-red-400',
    criticalThreshold: 5,
    icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
  },
];

function formatLargeNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function KpiCardRow() {
  const { data: stats, isLoading } = useOverviewStats();
  const { data: throughputData } = useThroughput();

  // Derive sparkline data from throughput for observation-related KPIs
  const sparklineData = useMemo(() => {
    if (!throughputData || throughputData.length === 0) return [];
    return throughputData
      .map((d) =>
        typeof d.obs_count === 'string' ? parseInt(d.obs_count, 10) || 0 : (d.obs_count ?? 0)
      )
      .slice(-12); // Last 12 data points
  }, [throughputData]);

  // Compute a "previous" value (first half avg vs second half avg) for delta
  const prevHalfAvg = useMemo(() => {
    if (sparklineData.length < 4) return 0;
    const mid = Math.floor(sparklineData.length / 2);
    const first = sparklineData.slice(0, mid);
    return first.reduce((s, v) => s + v, 0) / first.length;
  }, [sparklineData]);

  const currHalfAvg = useMemo(() => {
    if (sparklineData.length < 4) return 0;
    const mid = Math.floor(sparklineData.length / 2);
    const second = sparklineData.slice(mid);
    return second.reduce((s, v) => s + v, 0) / second.length;
  }, [sparklineData]);

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {CARDS.map((card) => {
        const value = stats?.[card.key] ?? 0;
        const isCritical = card.criticalThreshold != null && value >= card.criticalThreshold;

        return (
          <div
            key={card.key}
            className={clsx(
              'group relative overflow-hidden border-b-2 bg-surface-card px-3 py-2.5 transition-all',
              isCritical ? 'border-b-red-500/60' : 'border-b-transparent hover:border-b-border/40'
            )}
          >
            {/* Accent top border indicator */}
            {isCritical && <div className="absolute inset-0 bg-red-500/3 pointer-events-none" />}

            <div className="flex items-start justify-between">
              <div className="flex-1 min-w-0">
                {/* Label */}
                <div className="flex items-center gap-1.5">
                  <svg
                    className={clsx('h-3 w-3 shrink-0', card.accentClass)}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.5}
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d={card.icon} />
                  </svg>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-content-muted truncate">
                    {card.label}
                  </span>
                </div>

                {/* Value + delta */}
                <div className="mt-1 flex items-baseline gap-2">
                  {isLoading ? (
                    <div className="h-6 w-14 animate-pulse rounded bg-surface-secondary" />
                  ) : (
                    <>
                      <span
                        className={clsx(
                          'font-mono text-lg font-bold tracking-tight tabular-nums',
                          isCritical ? 'text-red-400' : 'text-content'
                        )}
                      >
                        {formatLargeNumber(value)}
                      </span>
                      {isCritical && (
                        <span className="inline-flex h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                      )}
                      {card.key === 'observations' && prevHalfAvg > 0 && (
                        <DeltaIndicator current={currHalfAvg} previous={prevHalfAvg} />
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Mini sparkline */}
              {card.key === 'observations' && sparklineData.length > 2 && (
                <Sparkline data={sparklineData} color={card.accentHex} />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
