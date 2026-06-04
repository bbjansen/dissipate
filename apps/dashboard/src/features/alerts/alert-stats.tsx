/* eslint-disable max-lines, react-hooks/purity -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import clsx from 'clsx';
import { PieChart, Pie, Cell } from 'recharts';
import { useAlerts } from './hooks/use-alerts';

const SEVERITY_CARDS = [
  {
    key: 'critical',
    label: 'Critical',
    color: '#ef4444',
    border: 'border-l-[#ef4444]',
    text: 'text-[#ef4444]',
    bg: 'bg-[#ef4444]/10',
    badge: 'bg-[#ef4444]/20 text-[#ef4444]',
  },
  {
    key: 'high',
    label: 'High',
    color: '#f97316',
    border: 'border-l-[#f97316]',
    text: 'text-[#f97316]',
    bg: 'bg-[#f97316]/10',
    badge: 'bg-[#f97316]/20 text-[#f97316]',
  },
  {
    key: 'medium',
    label: 'Medium',
    color: '#eab308',
    border: 'border-l-[#eab308]',
    text: 'text-[#eab308]',
    bg: 'bg-[#eab308]/10',
    badge: 'bg-[#eab308]/20 text-[#eab308]',
  },
  {
    key: 'low',
    label: 'Low',
    color: '#3b82f6',
    border: 'border-l-[#3b82f6]',
    text: 'text-[#3b82f6]',
    bg: 'bg-[#3b82f6]/10',
    badge: 'bg-[#3b82f6]/20 text-[#3b82f6]',
  },
  {
    key: 'info',
    label: 'Info',
    color: '#6b7280',
    border: 'border-l-[#6b7280]',
    text: 'text-[#6b7280]',
    bg: 'bg-[#6b7280]/10',
    badge: 'bg-[#6b7280]/20 text-[#6b7280]',
  },
] as const;

function SeverityDonut({ count, total, color }: { count: number; total: number; color: string }) {
  const fraction = total > 0 ? count / total : 0;
  const data = [
    { name: 'value', v: fraction },
    { name: 'rest', v: 1 - fraction },
  ];
  return (
    <PieChart width={40} height={40}>
      <Pie
        data={data}
        cx={20}
        cy={20}
        innerRadius={14}
        outerRadius={18}
        dataKey="v"
        startAngle={90}
        endAngle={-270}
        stroke="none"
        isAnimationActive
        animationDuration={800}
      >
        <Cell fill={color} />
        <Cell fill="#1f2937" />
      </Pie>
    </PieChart>
  );
}

function stableSince(hoursAgo: number): string {
  // Round to the nearest 5 minutes to keep the query key stable across renders
  const now = Math.floor(Date.now() / 300_000) * 300_000;
  return new Date(now - hoursAgo * 3_600_000).toISOString();
}

export function AlertStats() {
  const since24h = stableSince(24);
  const since48h = stableSince(48);
  const recent = useAlerts({ page: 1, limit: 1000, since: since24h });
  const previous = useAlerts({ page: 1, limit: 1000, since: since48h });

  const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  const prevCounts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };

  if (recent.data) {
    for (const alert of recent.data.items) {
      if (alert.severity in counts) counts[alert.severity]++;
    }
  }

  if (previous.data) {
    const cutoff = Date.now() - 86_400_000;
    for (const alert of previous.data.items) {
      const created = new Date(alert.created_at).getTime();
      if (created < cutoff && alert.severity in prevCounts) {
        prevCounts[alert.severity]++;
      }
    }
  }

  const isLoading = recent.isLoading;

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {SEVERITY_CARDS.map((s) => (
            <div
              key={s.key}
              className={clsx('rounded-xl border-l-4 bg-white/[0.02] p-4', s.border)}
            >
              <span
                className={clsx(
                  'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                  s.badge
                )}
              >
                {s.label}
              </span>
              <p className="mt-2 text-xs font-bold font-mono tabular-nums text-gray-700 animate-pulse">
                &mdash;
              </p>
              <p className="text-[10px] text-content-muted mt-1">Last 24h</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const hasData = !!recent.data;
  const totalAlerts = Object.values(counts).reduce((sum, c) => sum + c, 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {SEVERITY_CARDS.map((s) => {
          const count = hasData ? counts[s.key] : null;
          const prev = prevCounts[s.key];
          const diff = count != null ? count - prev : 0;
          const hasTrend = hasData && previous.data && prev > 0;

          return (
            <div
              key={s.key}
              className={clsx(
                'rounded-xl border-l-4 bg-white/[0.02] p-4 transition-all hover:bg-white/[0.04]',
                s.border
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={clsx(
                    'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                    s.badge
                  )}
                >
                  {s.label}
                </span>
                {hasTrend && diff !== 0 && (
                  <span
                    className={clsx(
                      'inline-flex items-center gap-0.5 text-[10px] font-medium',
                      diff > 0 ? 'text-[#ef4444]' : 'text-emerald-400'
                    )}
                  >
                    {diff > 0 ? (
                      <svg
                        className="h-3 w-3"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2.5}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4.5 19.5l15-15m0 0H8.25m11.25 0v11.25"
                        />
                      </svg>
                    ) : (
                      <svg
                        className="h-3 w-3"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2.5}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4.5 4.5l15 15m0 0V8.25m0 11.25H8.25"
                        />
                      </svg>
                    )}
                    {diff > 0 ? '+' : ''}
                    {diff}
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <SeverityDonut count={count ?? 0} total={totalAlerts} color={s.color} />
                <p
                  className={clsx(
                    'text-xs font-bold font-mono tabular-nums',
                    count != null ? s.text : 'text-content-muted'
                  )}
                >
                  {count != null ? count : 0}
                </p>
              </div>
              <p className="text-[10px] text-content-muted mt-1">Last 24h</p>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-content-muted">
          <span className="font-medium text-content-secondary tabular-nums">
            {hasData ? totalAlerts : '\u2014'}
          </span>{' '}
          total alerts in the last 24 hours
        </p>
      </div>
    </div>
  );
}
