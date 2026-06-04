/* eslint-disable max-lines, max-params -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useCallback } from 'react';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { useInvestigationDetailContext } from '../context/investigation-detail-context';
import type { InvestigationItem, InvestigationNote } from '../hooks/use-investigations';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatStatus(s: string): string {
  return s.replace(/_/g, ' ');
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ---------------------------------------------------------------------------
// Export logic
// ---------------------------------------------------------------------------

function buildReport(
  investigationId: string,
  investigationName: string,
  status: string,
  severity: string,
  items: InvestigationItem[],
  notes: InvestigationNote[]
): string {
  const lines: string[] = [];
  lines.push(`INVESTIGATION REPORT`);
  lines.push(`${'='.repeat(60)}`);
  lines.push(`Name: ${investigationName}`);
  lines.push(`Status: ${formatStatus(status)}`);
  lines.push(`Severity: ${severity}`);
  lines.push(`Total Evidence Items: ${items.length}`);
  lines.push(`Total Notes: ${notes.length}`);
  lines.push(`Exported: ${new Date().toISOString()}`);
  lines.push('');

  const typeCounts: Record<string, number> = {};
  for (const item of items) {
    typeCounts[item.item_type] = (typeCounts[item.item_type] ?? 0) + 1;
  }
  lines.push(`EVIDENCE BREAKDOWN`);
  lines.push(`${'-'.repeat(40)}`);
  for (const [type, count] of Object.entries(typeCounts)) {
    lines.push(`  ${type}: ${count}`);
  }
  lines.push('');

  const pinned = items.filter((i) => i.pinned);
  if (pinned.length > 0) {
    lines.push(`PINNED ITEMS`);
    lines.push(`${'-'.repeat(40)}`);
    for (const item of pinned) {
      lines.push(`  [${item.item_type.toUpperCase()}] ${item.label || item.item_id}`);
      if (item.notes) lines.push(`    Notes: ${item.notes}`);
    }
    lines.push('');
  }

  lines.push(`ALL EVIDENCE`);
  lines.push(`${'-'.repeat(40)}`);
  for (const item of items) {
    lines.push(
      `  [${item.item_type.toUpperCase()}] ${item.label || item.item_id} (${item.item_id})`
    );
    if (item.notes) lines.push(`    Notes: ${item.notes}`);
    lines.push(`    Added: ${formatTimestamp(item.added_at)}`);
  }
  lines.push('');

  if (notes.length > 0) {
    lines.push(`ANALYST NOTES`);
    lines.push(`${'-'.repeat(40)}`);
    for (const note of notes) {
      lines.push(`  [${formatTimestamp(note.created_at)}] ${note.author || 'Analyst'}:`);
      lines.push(`    ${note.content}`);
      lines.push('');
    }
  }

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Panel export
// ---------------------------------------------------------------------------

export function InvestigationActionsPanel() {
  const { investigationId, investigation, updateStatus } = useInvestigationDetailContext();
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);

  const handleExport = useCallback(() => {
    if (!investigation) return;
    const report = buildReport(
      investigationId,
      investigation.name,
      investigation.status,
      investigation.severity,
      investigation.items,
      investigation.notes
    );
    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `investigation-${investigationId.slice(0, 8)}-report.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }, [investigationId, investigation]);

  if (!investigation) return null;

  const isClosed = investigation.status === 'closed';
  const isArchived = investigation.status === 'archived';

  return (
    <>
      <div className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-content-muted">
          Actions
        </h2>

        <div className="space-y-2">
          {!isClosed && !isArchived && (
            <button
              type="button"
              onClick={() => setShowCloseConfirm(true)}
              className="flex w-full items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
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
                  d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              Close Investigation
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            className="flex w-full items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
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
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
              />
            </svg>
            Export Report
          </button>

          {!isArchived && (
            <button
              type="button"
              onClick={() => setShowArchiveConfirm(true)}
              className="flex w-full items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-xs text-content-muted transition-colors hover:bg-white/[0.04] hover:text-content-secondary"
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
                  d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
                />
              </svg>
              Archive
            </button>
          )}
        </div>
      </div>

      {showCloseConfirm && (
        <ConfirmDialog
          title="Close Investigation"
          message="Closing this investigation marks it as resolved. You can still view the evidence and notes but no new items can be added. This can be re-opened later."
          confirmLabel="Close Investigation"
          onConfirm={() => {
            updateStatus('closed');
            setShowCloseConfirm(false);
          }}
          onCancel={() => setShowCloseConfirm(false)}
        />
      )}

      {showArchiveConfirm && (
        <ConfirmDialog
          title="Archive Investigation"
          message="Archiving moves this investigation out of active view. All data is preserved and it can be restored by changing the status."
          confirmLabel="Archive"
          onConfirm={() => {
            updateStatus('archived');
            setShowArchiveConfirm(false);
          }}
          onCancel={() => setShowArchiveConfirm(false)}
        />
      )}
    </>
  );
}
