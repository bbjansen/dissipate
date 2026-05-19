'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { AuthGate } from '@/shared/components/AuthGate'
import type { IDockviewPanelProps } from '@/shared/components/DockviewWorkspace'
import { PanelShell } from '@/shared/components/DockviewWorkspace'
import type { WorkspaceConfig } from '@/shared/components/DockviewWorkspace'
import {
  AUDIT_PANELS,
  AUDIT_PRESETS,
  buildAuditPreset,
} from '@/features/audit/audit.workspace'
import {
  AuditFilterProvider,
  useAuditFilters,
  ACTION_OPTIONS,
  RESOURCE_TYPE_OPTIONS,
  DATE_RANGE_OPTIONS,
  actionDotColor,
  actionBadgeClasses,
  formatAction,
  formatTimestamp,
} from '@/features/audit/AuditFilterContext'
import { AuditActivityChart } from '@/features/audit/AuditActivityChart'
import { AuditActionBreakdown } from '@/features/audit/AuditActionBreakdown'
import { AuditActorActivity } from '@/features/audit/AuditActorActivity'
import type { AuditEntry } from '@/features/audit/hooks/useAuditLog'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

// ---------------------------------------------------------------------------
// AuditRow — kept as-is from original page
// ---------------------------------------------------------------------------

function AuditRow({
  entry,
  isExpanded,
  onToggle,
}: {
  entry: AuditEntry
  isExpanded: boolean
  onToggle: () => void
}) {
  const hasDetails = entry.details && Object.keys(entry.details).length > 0

  return (
    <>
      <tr
        className={`transition-colors cursor-pointer hover:bg-white/[0.04] ${isExpanded ? 'bg-surface-secondary/20' : ''}`}
        onClick={onToggle}
      >
        {/* Timeline dot */}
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
              <span className="text-[10px] text-content-muted uppercase tracking-wider">{entry.actor_role}</span>
            )}
          </div>
        </td>
        <td className="px-4 py-2.5">
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${actionBadgeClasses(entry.action)}`}>
            {formatAction(entry.action)}
          </span>
        </td>
        <td className="px-4 py-2.5">
          <div className="flex flex-col">
            <span className="text-xs text-content capitalize">{entry.resource_type}</span>
            {entry.resource_id && (
              <span className="text-[10px] text-content-muted font-mono truncate max-w-[200px]">{entry.resource_id}</span>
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
              <span className="text-[10px] font-mono tabular-nums">{Object.keys(entry.details).length} fields</span>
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
  )
}

// ---------------------------------------------------------------------------
// Panel wrapper components — consume filter context
// ---------------------------------------------------------------------------

function AuditLogPanel() {
  const { entries, data, page, totalPages, setPage, isLoading } = useAuditFilters()
  const [expandedRow, setExpandedRow] = useState<string | null>(null)

  const toggleRow = useCallback((id: string) => {
    setExpandedRow((prev) => (prev === id ? null : id))
  }, [])

  if (isLoading) {
    return (
      <PanelShell>
        <LoadingSkeleton count={8} className="h-12" />
      </PanelShell>
    )
  }

  return (
    <PanelShell>
      <div className="flex h-full flex-col">
        {/* Table */}
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border/60">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border/60 bg-white/[0.02]">
                <th className="w-6 px-2 py-3"></th>
                <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">Timestamp</th>
                <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">Actor</th>
                <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">Action</th>
                <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">Resource</th>
                <th className="px-4 py-3 font-medium text-content-secondary uppercase tracking-wider text-[10px]">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {entries.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-xs text-content-muted">
                    No audit log entries found for the selected filters.
                  </td>
                </tr>
              )}

              {entries.map((entry) => (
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

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex shrink-0 items-center justify-between pt-2">
            <span className="text-xs text-content-muted font-mono tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={!data?.hasPreviousPage}
                onClick={() => setPage(page - 1)}
                className="rounded-lg border border-border bg-surface-secondary/60 px-3 py-1.5 text-xs font-medium text-content transition-colors hover:border-border hover:bg-surface-secondary disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                disabled={!data?.hasNextPage}
                onClick={() => setPage(page + 1)}
                className="rounded-lg border border-border bg-surface-secondary/60 px-3 py-1.5 text-xs font-medium text-content transition-colors hover:border-border hover:bg-surface-secondary disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </PanelShell>
  )
}

function AuditTimelinePanel() {
  return (
    <PanelShell>
      <AuditActivityChart />
    </PanelShell>
  )
}

function AuditActionsPanel() {
  return (
    <PanelShell>
      <AuditActionBreakdown />
    </PanelShell>
  )
}

function AuditActorsPanel() {
  return (
    <PanelShell>
      <AuditActorActivity />
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// Header stats badges
// ---------------------------------------------------------------------------

function AuditStatsBadges() {
  const { data, todayTotal, mostCommonAction, isLoading } = useAuditFilters()

  if (isLoading) return null

  return (
    <>
      <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-4 py-2">
        <svg className="h-3.5 w-3.5 text-content-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
        </svg>
        <span className="text-[10px] uppercase tracking-widest text-content-muted">Total Events</span>
        <span className="font-mono text-xs tabular-nums text-content">{data?.total ?? '--'}</span>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-4 py-2">
        <svg className="h-3.5 w-3.5 text-content-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span className="text-[10px] uppercase tracking-widest text-content-muted">Events Today</span>
        <span className="font-mono text-xs tabular-nums text-content">{todayTotal ?? '--'}</span>
      </div>
      {mostCommonAction && (
        <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-4 py-2">
          <svg className="h-3.5 w-3.5 text-content-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
          </svg>
          <span className="text-[10px] uppercase tracking-widest text-content-muted">Most Common</span>
          <span className="text-xs text-content">{mostCommonAction}</span>
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Header action buttons (filter controls)
// ---------------------------------------------------------------------------

function AuditActionButtons() {
  const {
    action, resource_type, dateRange, actorSearch,
    setAction, setResourceType, setDateRange, setActorSearch,
  } = useAuditFilters()

  return (
    <div className="flex items-center gap-2">
      <select
        value={action}
        onChange={(e) => setAction(e.target.value)}
        className="rounded-lg border border-border bg-surface-secondary px-2 py-1 text-[10px] text-content focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
      >
        {ACTION_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>

      <select
        value={resource_type}
        onChange={(e) => setResourceType(e.target.value)}
        className="rounded-lg border border-border bg-surface-secondary px-2 py-1 text-[10px] text-content focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
      >
        {RESOURCE_TYPE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>

      <select
        value={dateRange}
        onChange={(e) => setDateRange(e.target.value)}
        className="rounded-lg border border-border bg-surface-secondary px-2 py-1 text-[10px] text-content focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
      >
        {DATE_RANGE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>

      <input
        type="text"
        placeholder="Filter by actor ID..."
        value={actorSearch}
        onChange={(e) => setActorSearch(e.target.value)}
        className="rounded-lg border border-border bg-surface-secondary px-2 py-1 text-[10px] text-content placeholder-content-muted focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30 w-40"
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Panel components map
// ---------------------------------------------------------------------------

const panelComponents: Record<string, React.FC<IDockviewPanelProps>> = {
  'audit-log': () => <AuditLogPanel />,
  'audit-timeline': () => <AuditTimelinePanel />,
  'audit-actions': () => <AuditActionsPanel />,
  'audit-actors': () => <AuditActorsPanel />,
}

// ---------------------------------------------------------------------------
// Inner page (needs Suspense boundary for useSearchParams in context)
// ---------------------------------------------------------------------------

function AuditPageInner() {
  const [Workspace, setWorkspace] = useState<typeof import('@/shared/components/DockviewWorkspace').DockviewWorkspace | null>(null)

  useEffect(() => {
    let cancelled = false
    import('@/shared/components/DockviewWorkspace').then((mod) => {
      if (!cancelled) setWorkspace(() => mod.DockviewWorkspace)
    })
    return () => { cancelled = true }
  }, [])

  if (!Workspace) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface">
        <div className="flex items-center gap-3 text-xs text-content-muted">
          <svg className="h-5 w-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading workspace...
        </div>
      </div>
    )
  }

  const auditConfig: WorkspaceConfig = {
    pageId: 'audit',
    title: 'Audit Log',
    subtitle: 'Track all analyst and system actions across the platform',
    components: panelComponents,
    panels: AUDIT_PANELS,
    presets: AUDIT_PRESETS,
    buildPreset: buildAuditPreset,
    defaultPreset: 'overview',
    stats: <AuditStatsBadges />,
    actions: <AuditActionButtons />,
  }

  return <Workspace config={auditConfig} />
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function AuditPage() {
  return (
    <AuthGate feature="Audit Log" preview="Review all platform actions for compliance and investigation">
      <Suspense fallback={<div className="p-6"><LoadingSkeleton count={4} className="h-20" /></div>}>
        <AuditFilterProvider>
          <AuditPageInner />
        </AuditFilterProvider>
      </Suspense>
    </AuthGate>
  )
}
