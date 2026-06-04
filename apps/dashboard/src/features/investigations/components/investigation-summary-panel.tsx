'use client';

import { useMemo } from 'react';
import { useInvestigationDetailContext } from '../context/investigation-detail-context';
import type { InvestigationItem, InvestigationNote } from '../hooks/use-investigations';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ITEM_TYPE_STYLES: Record<string, string> = {
  observation: 'bg-blue-500/15 text-blue-400',
  account: 'bg-emerald-500/15 text-emerald-400',
  campaign: 'bg-purple-500/15 text-purple-400',
  entity: 'bg-amber-500/15 text-amber-400',
  alert: 'bg-red-500/15 text-red-400',
};

const SEVERITY_STYLES: Record<string, string> = {
  low: 'bg-green-500/15 text-green-400',
  medium: 'bg-amber-500/15 text-amber-400',
  high: 'bg-orange-500/15 text-orange-400',
  critical: 'bg-red-500/15 text-red-400',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// ---------------------------------------------------------------------------
// SummaryView
// ---------------------------------------------------------------------------

function SummaryView({
  items,
  notes,
  severity,
}: {
  items: InvestigationItem[];
  notes: InvestigationNote[];
  severity: string;
}) {
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      counts[item.item_type] = (counts[item.item_type] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const dateRange = useMemo(() => {
    if (items.length === 0) return null;
    const timestamps = items.map((i) => new Date(i.added_at).getTime());
    return {
      earliest: new Date(Math.min(...timestamps)),
      latest: new Date(Math.max(...timestamps)),
    };
  }, [items]);

  const topEntities = useMemo(() => {
    const labelCounts: Record<string, number> = {};
    for (const item of items) {
      if (item.label) {
        labelCounts[item.label] = (labelCounts[item.label] ?? 0) + 1;
      }
    }
    return Object.entries(labelCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5);
  }, [items]);

  const typeOrder = ['observation', 'account', 'campaign', 'entity', 'alert'];

  return (
    <div className="space-y-4">
      {/* Severity */}
      <div className="rounded-lg bg-white/[0.02] p-3">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
          Severity
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${SEVERITY_STYLES[severity] ?? SEVERITY_STYLES.medium}`}
        >
          {severity}
        </span>
      </div>

      {/* Items by type */}
      <div className="rounded-lg bg-white/[0.02] p-3">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
          Evidence by Type
        </div>
        {items.length === 0 ? (
          <p className="text-xs text-content-muted">No items yet.</p>
        ) : (
          <div className="space-y-1.5">
            {typeOrder
              .filter((t) => typeCounts[t])
              .map((type) => {
                const count = typeCounts[type];
                const maxCount = Math.max(...Object.values(typeCounts));
                const pct = maxCount > 0 ? (count / maxCount) * 100 : 0;

                return (
                  <div key={type} className="flex items-center gap-2">
                    <span
                      className={`w-16 text-right text-[10px] font-semibold uppercase tracking-wider ${ITEM_TYPE_STYLES[type]?.split(' ').find((c) => c.startsWith('text-')) ?? 'text-content-secondary'}`}
                    >
                      {type}
                    </span>
                    <div className="flex-1 h-[1.5px] rounded-full bg-white/[0.04] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          ITEM_TYPE_STYLES[type]
                            ?.split(' ')
                            .find((c) => c.startsWith('bg-'))
                            ?.replace('/15', '/40') ?? 'bg-gray-500/40'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-6 text-right font-mono tabular-nums text-[10px] text-content-secondary">
                      {count}
                    </span>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Top entities */}
      {topEntities.length > 0 && (
        <div className="rounded-lg bg-white/[0.02] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
            Top Labels
          </div>
          <div className="space-y-1">
            {topEntities.map(([label, count]) => (
              <div key={label} className="flex items-center justify-between gap-2">
                <span className="truncate text-xs text-content">{label}</span>
                <span className="shrink-0 font-mono tabular-nums text-[10px] text-content-muted">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Date range */}
      {dateRange && (
        <div className="rounded-lg bg-white/[0.02] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
            Evidence Date Range
          </div>
          <div className="flex items-center gap-2 text-xs text-content-secondary">
            <span className="font-mono tabular-nums">
              {formatDate(dateRange.earliest.toISOString())}
            </span>
            <span className="text-content-muted">&ndash;</span>
            <span className="font-mono tabular-nums">
              {formatDate(dateRange.latest.toISOString())}
            </span>
          </div>
        </div>
      )}

      {/* Analyst activity */}
      <div className="rounded-lg bg-white/[0.02] p-3">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-2">
          Analyst Activity
        </div>
        <div className="flex items-center gap-4 text-xs text-content-secondary">
          <span className="font-mono tabular-nums">{notes.length} notes</span>
          <span className="font-mono tabular-nums">
            {items.filter((i) => i.pinned).length} pinned
          </span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel export
// ---------------------------------------------------------------------------

export function InvestigationSummaryPanel() {
  const { investigation } = useInvestigationDetailContext();
  if (!investigation) return null;

  return (
    <SummaryView
      items={investigation.items}
      notes={investigation.notes}
      severity={investigation.severity}
    />
  );
}
