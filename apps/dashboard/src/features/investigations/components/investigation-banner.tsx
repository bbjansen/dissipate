'use client';

import { useState, useRef, useEffect } from 'react';
import { useInvestigationDetailContext } from '../context/investigation-detail-context';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STATUS_OPTIONS = ['open', 'in_progress', 'closed', 'archived'] as const;
const SEVERITY_OPTIONS = ['low', 'medium', 'high', 'critical'] as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatStatus(s: string): string {
  return s.replace(/_/g, ' ');
}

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

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// ---------------------------------------------------------------------------
// Banner
// ---------------------------------------------------------------------------

export function InvestigationBanner() {
  const { investigation, updateStatus, updateSeverity, updateName, updateError } =
    useInvestigationDetailContext();

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(investigation?.name ?? '');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  if (!investigation) return null;

  const commitNameEdit = () => {
    const trimmed = editName.trim();
    if (trimmed && trimmed !== investigation.name) {
      updateName(trimmed);
    } else {
      setEditName(investigation.name);
    }
    setEditing(false);
  };

  return (
    <div className="bg-white/[0.01] px-4 py-3">
      {updateError && (
        <div className="mb-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          Failed to update investigation. Please try again.
        </div>
      )}
      {/* Name + Controls row */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              ref={inputRef}
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onBlur={commitNameEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitNameEdit();
                if (e.key === 'Escape') {
                  setEditName(investigation.name);
                  setEditing(false);
                }
              }}
              className="w-full rounded border border-cyan-500/40 bg-transparent px-1 py-0.5 text-xs font-semibold text-content outline-none ring-1 ring-cyan-500/20"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditName(investigation.name);
                setEditing(true);
              }}
              className="group flex items-center gap-1.5 text-xs font-semibold text-content transition-colors hover:text-white"
              title="Click to edit name"
            >
              {investigation.name}
              <svg
                className="h-3 w-3 text-content-muted opacity-0 transition-opacity group-hover:opacity-100"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
                />
              </svg>
            </button>
          )}
          {investigation.description && (
            <p className="mt-1 text-xs text-content-muted">{investigation.description}</p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={investigation.status}
            onChange={(e) => updateStatus(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-content outline-none transition-colors focus:border-cyan-500/50"
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {formatStatus(s)}
              </option>
            ))}
          </select>
          <select
            value={investigation.severity}
            onChange={(e) => updateSeverity(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-content outline-none transition-colors focus:border-cyan-500/50"
          >
            {SEVERITY_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Meta info row */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-content-muted">
        {investigation.lead_analyst && (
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
            <span className="text-content-secondary">{investigation.lead_analyst}</span>
          </span>
        )}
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
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"
            />
          </svg>
          Created{' '}
          <span className="font-mono tabular-nums text-content-secondary">
            {formatDate(investigation.created_at)}
          </span>
        </span>
        <span className="flex items-center gap-1">
          Updated{' '}
          <span className="font-mono tabular-nums text-content-secondary">
            {formatRelative(investigation.updated_at)}
          </span>
        </span>
        <span className="flex items-center gap-1 font-mono tabular-nums">
          <span className="text-content-secondary">{investigation.items.length}</span> items
        </span>
        <span className="flex items-center gap-1 font-mono tabular-nums">
          <span className="text-content-secondary">{investigation.notes.length}</span> notes
        </span>
      </div>
    </div>
  );
}
