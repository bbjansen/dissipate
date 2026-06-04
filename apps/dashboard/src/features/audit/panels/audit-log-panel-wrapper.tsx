/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useCallback, useState } from 'react';
import { PanelShell, PanelShellBasic, type PanelDataState } from '@/shared/components/panel-shell';
import { useOptionalContext } from '@/shared/hooks/use-optional-context';
import { AuditFilterContext } from '../audit-filter-context';
import {
  useAuditFilters,
  actionDotColor,
  actionBadgeClasses,
  formatAction,
  formatTimestamp,
} from '../audit-filter-context';
import type { AuditEntry } from '../hooks/use-audit-log';

// ---------------------------------------------------------------------------
// AuditRow
// ---------------------------------------------------------------------------

function AuditRow({
  entry,
  isExpanded,
  onToggle,
}: {
  entry: AuditEntry;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const hasDetails = entry.details && Object.keys(entry.details).length > 0;

  return (
    <>
      <tr
        className={`transition-colors cursor-pointer hover:bg-white/[0.04] ${isExpanded ? 'bg-surface-secondary/20' : ''}`}
        onClick={onToggle}
      >
        <td className="w-6 px-2 py-2.5">
          <div className="flex justify-center">
            <div className={`h-2 w-2 rounded-full ${actionDotColor(entry.action)}`} />
          </div>
        </td>
        <td className="px-4 py-2.5 text-content font-mono tabular-nums whitespace-nowrap text-xs">
          {formatTimestamp(entry.created_at)}
        </td>
        <td className="px-4 py-2.5">
          <div className="flex flex-col">
            <span className="text-xs text-content truncate max-w-[180px]">
              {entry.actor_email ?? entry.actor_id ?? 'System'}
            </span>
            {entry.actor_role && (
              <span className="text-[10px] text-content-muted uppercase tracking-wider">
                {entry.actor_role}
              </span>
            )}
          </div>
        </td>
        <td className="px-4 py-2.5">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${actionBadgeClasses(entry.action)}`}
          >
            {formatAction(entry.action)}
          </span>
        </td>
        <td className="px-4 py-2.5">
          <div className="flex flex-col">
            <span className="text-xs text-content capitalize">{entry.resource_type}</span>
            {entry.resource_id && (
              <span className="text-[10px] text-content-muted font-mono truncate max-w-[200px]">
                {entry.resource_id}
              </span>
            )}
          </div>
        </td>
        <td className="px-4 py-2.5 text-content-muted">
          {hasDetails ? (
            <button className="flex items-center gap-1 text-content-secondary hover:text-content transition-colors">
              <svg
                className={`h-3 w-3 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
              <span className="text-[10px] font-mono tabular-nums">
                {Object.keys(entry.details).length} fields
              </span>
            </button>
          ) : (
            <span className="text-[10px] text-content-muted">--</span>
          )}
        </td>
      </tr>
      {isExpanded && hasDetails && (
        <tr className="bg-surface-secondary/40">
          <td colSpan={6} className="px-4 py-3">
            <pre className="rounded-lg bg-surface p-3 text-[11px] text-content font-mono overflow-x-auto max-h-64">
              {JSON.stringify(entry.details, null, 2)}
            </pre>
          </td>
        </tr>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// AuditLogPanelWrapper
// ---------------------------------------------------------------------------

export function AuditLogPanelWrapper() {
  const ctx = useOptionalContext(AuditFilterContext);

  if (!ctx) {
    return (
      <PanelShellBasic>
        <div className="flex h-full flex-col items-center justify-center gap-2 text-content-muted">
          <p className="text-xs">Use the Audit page for the full audit log</p>
        </div>
      </PanelShellBasic>
    );
  }

  return <AuditLogPanelInner />;
}

// ---------------------------------------------------------------------------

interface AuditLogData {
  entries: AuditEntry[];
  page: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

function useAuditLogData(): { state: PanelDataState<AuditLogData>; setPage: (p: number) => void } {
  const { entries, data, page, totalPages, setPage, isLoading } = useAuditFilters();
  const state: PanelDataState<AuditLogData> = {
    data: !isLoading
      ? {
          entries,
          page,
          totalPages,
          hasPreviousPage: data?.hasPreviousPage ?? false,
          hasNextPage: data?.hasNextPage ?? false,
        }
      : undefined,
    isLoading,
    isEmpty: !isLoading && entries.length === 0,
    isError: false,
    error: undefined,
    retry: undefined,
  };
  return { state, setPage };
}

function AuditLogPanelInner() {
  const { state, setPage } = useAuditLogData();
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const toggleRow = useCallback((id: string) => {
    setExpandedRow((prev) => (prev === id ? null : id));
  }, []);

  return (
    <PanelShell state={state} emptyMessage="No audit log entries found for the selected filters.">
      {(data) => (
        <div className="flex h-full flex-col">
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border/60">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 bg-white/[0.02]">
                  <th className="w-6 px-2 py-3"></th>
                  <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">
                    Timestamp
                  </th>
                  <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">
                    Actor
                  </th>
                  <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">
                    Action
                  </th>
                  <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">
                    Resource
                  </th>
                  <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {data.entries.map((entry) => (
                  <AuditRow
                    key={entry.id}
                    entry={entry}
                    isExpanded={expandedRow === entry.id}
                    onToggle={() => toggleRow(entry.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {data.totalPages > 1 && (
            <div className="flex shrink-0 items-center justify-between pt-2">
              <span className="text-xs text-content-muted font-mono tabular-nums">
                Page {data.page} of {data.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={!data.hasPreviousPage}
                  onClick={() => setPage(data.page - 1)}
                  className="rounded-lg border border-border bg-surface-secondary/60 px-3 py-1.5 text-xs font-medium text-content transition-colors hover:border-border hover:bg-surface-secondary disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  disabled={!data.hasNextPage}
                  onClick={() => setPage(data.page + 1)}
                  className="rounded-lg border border-border bg-surface-secondary/60 px-3 py-1.5 text-xs font-medium text-content transition-colors hover:border-border hover:bg-surface-secondary disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </PanelShell>
  );
}
