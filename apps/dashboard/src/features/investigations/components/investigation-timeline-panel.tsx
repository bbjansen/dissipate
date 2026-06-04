'use client';

import { useInvestigationTimeline, type TimelineEntry } from '../hooks/use-investigations';
import { useInvestigationDetailContext } from '../context/investigation-detail-context';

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

const ITEM_TYPE_DOT_COLORS: Record<string, string> = {
  observation: 'border-blue-500/60 bg-blue-500/20',
  account: 'border-emerald-500/60 bg-emerald-500/20',
  campaign: 'border-purple-500/60 bg-purple-500/20',
  entity: 'border-amber-500/60 bg-amber-500/20',
  alert: 'border-red-500/60 bg-red-500/20',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

// ---------------------------------------------------------------------------
// TimelineView
// ---------------------------------------------------------------------------

function TimelineView({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-white/[0.06] px-6 py-8 text-center">
        <p className="text-xs text-content-muted">Timeline is empty.</p>
        <p className="mt-1 text-[10px] text-content-muted">
          Add items or notes to see activity here.
        </p>
      </div>
    );
  }

  return (
    <div className="relative space-y-0">
      <div className="absolute left-[7px] top-2 bottom-2 w-px bg-white/[0.06]" />
      {entries.map((entry) => {
        const dotStyle =
          entry.entry_type === 'note'
            ? 'border-cyan-500/60 bg-cyan-500/20'
            : (ITEM_TYPE_DOT_COLORS[entry.item_type ?? ''] ?? 'border-gray-600 bg-gray-800');

        return (
          <div key={entry.id} className="relative flex gap-3 py-2">
            <div
              className={`relative z-10 mt-1 h-[14px] w-[14px] shrink-0 rounded-full border-2 ${dotStyle}`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {entry.entry_type === 'item' && entry.item_type && (
                  <span
                    className={`inline-flex rounded px-1 py-0.5 text-[8px] font-bold uppercase tracking-wider ${ITEM_TYPE_STYLES[entry.item_type] ?? 'bg-gray-500/15 text-content-secondary'}`}
                  >
                    {entry.item_type}
                  </span>
                )}
                {entry.entry_type === 'note' && (
                  <span className="inline-flex rounded bg-cyan-500/15 px-1 py-0.5 text-[8px] font-bold uppercase tracking-wider text-cyan-400">
                    note
                  </span>
                )}
                <span className="truncate text-xs text-content">
                  {entry.entry_type === 'item'
                    ? entry.label || entry.item_id || 'Item added'
                    : entry.notes
                      ? entry.notes.slice(0, 80) + (entry.notes.length > 80 ? '...' : '')
                      : 'Note'}
                </span>
                <span className="ml-auto shrink-0 text-[9px] font-mono tabular-nums text-content-muted">
                  {formatRelative(entry.timestamp)}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel export
// ---------------------------------------------------------------------------

export function InvestigationTimelinePanel() {
  const { investigationId } = useInvestigationDetailContext();
  const { data: timeline } = useInvestigationTimeline(investigationId);

  return (
    <div className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-widest text-content-muted">
        Timeline ({timeline?.length ?? 0})
      </h2>
      <TimelineView entries={timeline ?? []} />
    </div>
  );
}
