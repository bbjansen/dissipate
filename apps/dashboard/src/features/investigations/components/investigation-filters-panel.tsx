/* eslint-disable jsx-a11y/label-has-associated-control -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useInvestigationListFilters } from '../context/investigation-list-filter-context';
import { PanelShell } from '@/shared/components/dockview-workspace';
import type { SortKey } from '../context/investigation-list-filter-context';

export function InvestigationFiltersPanel() {
  const {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    severityFilter,
    setSeverityFilter,
    sortKey,
    setSortKey,
    sortOrder,
    setSortOrder,
  } = useInvestigationListFilters();

  return (
    <PanelShell>
      <div className="space-y-4">
        {/* Search */}
        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-1.5">
            Search
          </label>
          <div className="relative">
            <svg
              className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-content-muted"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
              />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search investigations..."
              className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] py-1.5 pl-8 pr-3 text-xs text-content placeholder-content-muted outline-none transition-colors focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/20"
            />
          </div>
        </div>

        {/* Status filter */}
        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-1.5">
            Status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-content outline-none transition-colors focus:border-cyan-500/40"
          >
            <option value="">All Status</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="closed">Closed</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        {/* Severity filter */}
        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-1.5">
            Severity
          </label>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="w-full rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-content outline-none transition-colors focus:border-cyan-500/40"
          >
            <option value="">All Severity</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>

        {/* Sort */}
        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-widest text-content-muted mb-1.5">
            Sort By
          </label>
          <div className="flex items-center gap-1">
            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="flex-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-content outline-none transition-colors focus:border-cyan-500/40"
            >
              <option value="created_at">Date</option>
              <option value="item_count">Items</option>
              <option value="severity">Severity</option>
            </select>
            <button
              type="button"
              onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-1.5 text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
              title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
            >
              {sortOrder === 'desc' ? (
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
                    d="M19.5 13.5L12 21m0 0l-7.5-7.5M12 21V3"
                  />
                </svg>
              ) : (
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
                    d="M4.5 10.5L12 3m0 0l7.5 7.5M12 3v18"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
    </PanelShell>
  );
}
