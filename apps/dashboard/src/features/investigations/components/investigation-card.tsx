/* eslint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Investigation } from '../hooks/use-investigations';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const STATUS_STYLES: Record<string, string> = {
  open: 'bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30',
  in_progress: 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30',
  closed: 'bg-gray-500/15 text-content-secondary ring-1 ring-gray-500/30',
  archived: 'bg-gray-500/10 text-content-muted ring-1 ring-gray-500/20',
};

export const STATUS_DOT_COLORS: Record<string, string> = {
  open: 'bg-cyan-400',
  in_progress: 'bg-amber-400',
  closed: 'bg-gray-400',
  archived: 'bg-gray-600',
};

export const SEVERITY_STYLES: Record<string, string> = {
  low: 'bg-green-500/15 text-green-400',
  medium: 'bg-amber-500/15 text-amber-400',
  high: 'bg-orange-500/15 text-orange-400',
  critical: 'bg-red-500/15 text-red-400',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function formatRelative(iso: string): string {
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

export function formatStatus(s: string): string {
  return s.replace(/_/g, ' ');
}

// ---------------------------------------------------------------------------
// Investigation Card
// ---------------------------------------------------------------------------

export function InvestigationCard({
  inv,
  onDelete,
}: {
  inv: Investigation;
  onDelete: (id: string) => void;
}) {
  const router = useRouter();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => router.push(`/investigations/${inv.investigation_id}`)}
        className="group relative flex w-full flex-col gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] p-4 text-left transition-all hover:bg-white/[0.04] hover:border-white/[0.1]"
      >
        {/* Row 1: status dot, name, severity badge, delete */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_COLORS[inv.status] ?? STATUS_DOT_COLORS.open}`}
            />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-xs font-medium text-content group-hover:text-white">
                {inv.name}
              </h3>
              {inv.description && (
                <p className="mt-0.5 line-clamp-2 text-xs text-content-muted">{inv.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${SEVERITY_STYLES[inv.severity] ?? SEVERITY_STYLES.medium}`}
            >
              {inv.severity}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowDeleteConfirm(true);
              }}
              className="rounded p-1 text-content-muted opacity-0 transition-all hover:bg-red-500/10 hover:text-red-400 group-hover:opacity-100"
              aria-label="Delete investigation"
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Row 2: status badge + item type counts + note count */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${STATUS_STYLES[inv.status] ?? STATUS_STYLES.open}`}
          >
            {formatStatus(inv.status)}
          </span>

          {/* Mini type icons with counts */}
          <div className="flex items-center gap-3 ml-1">
            <span className="flex items-center gap-1 text-[10px] text-content-muted">
              <svg
                className="h-3 w-3"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                />
              </svg>
              <span className="font-mono tabular-nums">{inv.item_count}</span>
              <span className="text-content-muted">items</span>
            </span>
            <span className="flex items-center gap-1 text-[10px] text-content-muted">
              <svg
                className="h-3 w-3"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
                />
              </svg>
              <span className="font-mono tabular-nums">{inv.note_count}</span>
              <span className="text-content-muted">notes</span>
            </span>
          </div>
        </div>

        {/* Row 3: tags, lead analyst, date */}
        <div className="flex items-center gap-3 text-[10px] text-content-muted">
          {inv.tags && inv.tags.length > 0 && (
            <div className="flex items-center gap-1">
              {inv.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-white/[0.04] px-1.5 py-0.5 text-[9px] text-content-secondary"
                >
                  {tag}
                </span>
              ))}
              {inv.tags.length > 3 && (
                <span className="text-[9px] text-content-muted">+{inv.tags.length - 3}</span>
              )}
            </div>
          )}
          {inv.lead_analyst && (
            <span className="flex items-center gap-1">
              <svg
                className="h-3 w-3 text-content-muted"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
                />
              </svg>
              <span className="text-content-secondary">{inv.lead_analyst}</span>
            </span>
          )}
          <span className="ml-auto font-mono tabular-nums">{formatRelative(inv.created_at)}</span>
        </div>
      </button>

      {/* Delete confirmation dialog */}
      {showDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDeleteConfirm(false);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-white/[0.08] bg-surface-secondary p-6 shadow-2xl">
            <div className="mb-3 flex items-center gap-2">
              <div className="rounded-full bg-red-500/10 p-2">
                <svg
                  className="h-4 w-4 text-red-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                  />
                </svg>
              </div>
              <h3 className="text-xs font-semibold text-content">Delete Investigation</h3>
            </div>
            <p className="text-xs text-content-secondary leading-relaxed">
              Are you sure you want to delete{' '}
              <span className="font-medium text-content">{inv.name}</span>? This will permanently
              remove all evidence items and notes. This action cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="rounded-lg border border-white/[0.08] px-3.5 py-1.5 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(inv.investigation_id);
                  setShowDeleteConfirm(false);
                }}
                className="rounded-lg bg-red-500/20 px-3.5 py-1.5 text-xs font-medium text-red-400 ring-1 ring-red-500/30 transition-all hover:bg-red-500/30"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
