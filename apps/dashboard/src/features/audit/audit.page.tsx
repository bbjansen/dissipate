'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { DockviewWorkspace, type WorkspaceConfig } from '@/shared/components/dockview-workspace';
import { auditPanelComponents } from './panels';
import {
  AUDIT_PANELS,
  AUDIT_PRESETS,
  AUDIT_DEFAULT_PRESET,
  buildAuditPreset,
} from './audit.workspace';
import {
  useAuditFilters,
  ACTION_OPTIONS,
  RESOURCE_TYPE_OPTIONS,
  DATE_RANGE_OPTIONS,
} from './audit-filter-context';

// ---------------------------------------------------------------------------
// Header stats badges
// ---------------------------------------------------------------------------

function AuditStatsBadges() {
  const { data, todayTotal, mostCommonAction, isLoading } = useAuditFilters();

  if (isLoading) return null;

  return (
    <>
      <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-4 py-2">
        <svg
          className="h-3.5 w-3.5 text-content-secondary"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z"
          />
        </svg>
        <span className="text-[10px] uppercase tracking-widest text-content-muted">
          Total Events
        </span>
        <span className="font-mono text-xs tabular-nums text-content">{data?.total ?? '--'}</span>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-4 py-2">
        <svg
          className="h-3.5 w-3.5 text-content-secondary"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        <span className="text-[10px] uppercase tracking-widest text-content-muted">
          Events Today
        </span>
        <span className="font-mono text-xs tabular-nums text-content">{todayTotal ?? '--'}</span>
      </div>
      {mostCommonAction && (
        <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-white/[0.02] px-4 py-2">
          <svg
            className="h-3.5 w-3.5 text-content-secondary"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"
            />
          </svg>
          <span className="text-[10px] uppercase tracking-widest text-content-muted">
            Most Common
          </span>
          <span className="text-xs text-content">{mostCommonAction}</span>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Header action buttons (filter controls)
// ---------------------------------------------------------------------------

function AuditActionButtons() {
  const {
    action,
    resource_type,
    dateRange,
    actorSearch,
    setAction,
    setResourceType,
    setDateRange,
    setActorSearch,
  } = useAuditFilters();

  return (
    <div className="flex items-center gap-2">
      <select
        value={action}
        onChange={(e) => setAction(e.target.value)}
        className="rounded-lg border border-border bg-surface-secondary px-2 py-1 text-[10px] text-content focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
      >
        {ACTION_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <select
        value={resource_type}
        onChange={(e) => setResourceType(e.target.value)}
        className="rounded-lg border border-border bg-surface-secondary px-2 py-1 text-[10px] text-content focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
      >
        {RESOURCE_TYPE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <select
        value={dateRange}
        onChange={(e) => setDateRange(e.target.value)}
        className="rounded-lg border border-border bg-surface-secondary px-2 py-1 text-[10px] text-content focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
      >
        {DATE_RANGE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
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
  );
}

// ---------------------------------------------------------------------------
// Page inner
// ---------------------------------------------------------------------------

const config: WorkspaceConfig = {
  pageId: 'audit',
  title: 'Audit Log',
  subtitle: 'Track all analyst and system actions across the platform',
  components: auditPanelComponents as any,
  panels: AUDIT_PANELS,
  presets: AUDIT_PRESETS,
  buildPreset: buildAuditPreset,
  defaultPreset: AUDIT_DEFAULT_PRESET,
};

export function AuditPageInner() {
  return (
    <DockviewWorkspace
      config={config}
      stats={<AuditStatsBadges />}
      actions={<AuditActionButtons />}
    />
  );
}
