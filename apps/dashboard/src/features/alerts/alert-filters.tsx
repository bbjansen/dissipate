/* eslint-disable max-lines, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import clsx from 'clsx';
import { SaveViewButton } from '@/shared/components/save-view-button';

export interface FilterState {
  severities: string[];
  type: string;
  dateRange: string;
  page: number;
  search: string;
}

interface AlertFiltersProps {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  total: number;
  limit: number;
}

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'] as const;

const SEVERITY_STYLES: Record<string, { active: string; inactive: string; dot: string }> = {
  critical: {
    active: 'bg-[#ef4444]/20 text-[#ef4444] ring-1 ring-[#ef4444]/40',
    inactive: 'bg-gray-800/60 text-content-secondary hover:bg-white/[0.04] hover:text-[#ef4444]',
    dot: 'bg-[#ef4444]',
  },
  high: {
    active: 'bg-[#f97316]/20 text-[#f97316] ring-1 ring-[#f97316]/40',
    inactive: 'bg-gray-800/60 text-content-secondary hover:bg-white/[0.04] hover:text-[#f97316]',
    dot: 'bg-[#f97316]',
  },
  medium: {
    active: 'bg-[#eab308]/20 text-[#eab308] ring-1 ring-[#eab308]/40',
    inactive: 'bg-gray-800/60 text-content-secondary hover:bg-white/[0.04] hover:text-[#eab308]',
    dot: 'bg-[#eab308]',
  },
  low: {
    active: 'bg-[#3b82f6]/20 text-[#3b82f6] ring-1 ring-[#3b82f6]/40',
    inactive: 'bg-gray-800/60 text-content-secondary hover:bg-white/[0.04] hover:text-[#3b82f6]',
    dot: 'bg-[#3b82f6]',
  },
  info: {
    active: 'bg-[#6b7280]/20 text-[#6b7280] ring-1 ring-[#6b7280]/40',
    inactive: 'bg-gray-800/60 text-content-secondary hover:bg-white/[0.04] hover:text-[#6b7280]',
    dot: 'bg-[#6b7280]',
  },
};

const TYPES = [
  { value: '', label: 'All types' },
  { value: 'score_threshold', label: 'Score threshold' },
  { value: 'new_coordination', label: 'New coordination' },
  { value: 'campaign_detected', label: 'Campaign detected' },
];

const DATE_RANGES = [
  { value: '1h', label: '1h' },
  { value: '24h', label: '24h' },
  { value: '7d', label: '7d' },
  { value: '', label: 'All time' },
];

function toggleSeverity(current: string[], severity: string): string[] {
  return current.includes(severity)
    ? current.filter((s) => s !== severity)
    : [...current, severity];
}

export function AlertFilters({ filters, onChange, total, limit }: AlertFiltersProps) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const hasActiveFilters =
    filters.severities.length > 0 ||
    filters.type !== '' ||
    filters.dateRange !== '24h' ||
    filters.search !== '';
  const [localSearch, setLocalSearch] = useState(filters.search);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLocalSearch(filters.search);
  }, [filters.search]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  function handleSearchInput(value: string) {
    setLocalSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onChange({ ...filters, search: value, page: 1 });
    }, 300);
  }

  const getFilters = useCallback(() => {
    const result: Record<string, string> = {};
    if (filters.severities.length > 0) result.severities = filters.severities.join(',');
    if (filters.type) result.type = filters.type;
    if (filters.dateRange && filters.dateRange !== '24h') result.dateRange = filters.dateRange;
    if (filters.search) result.search = filters.search;
    return result;
  }, [filters]);

  return (
    <div className="rounded-xl bg-white/[0.02] p-4 space-y-4">
      {/* Save view button row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-1 w-3 rounded-full bg-blue-500" />
          <span className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
            Filters
          </span>
        </div>
        <SaveViewButton page="/alerts" getFilters={getFilters} />
      </div>

      {/* Search bar */}
      <div className="relative">
        <svg
          className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-muted"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <input
          type="text"
          value={localSearch}
          onChange={(e) => handleSearchInput(e.target.value)}
          placeholder="Search alerts by title or body..."
          className="w-full rounded-lg border border-border bg-gray-800/80 py-2 pl-9 pr-8 text-xs text-content placeholder-content-muted transition-colors hover:border-gray-600 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30"
        />
        {localSearch && (
          <button
            onClick={() => {
              setLocalSearch('');
              onChange({ ...filters, search: '', page: 1 });
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-content-muted hover:text-white transition-colors"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Filter controls row */}
      <div className="flex flex-wrap items-center gap-4">
        {/* Severity chips */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-content-muted">
            Severity
          </span>
          <div className="flex items-center gap-1.5">
            {SEVERITIES.map((sev) => {
              const isActive = filters.severities.length === 0 || filters.severities.includes(sev);
              const styles = SEVERITY_STYLES[sev];
              return (
                <button
                  key={sev}
                  onClick={() =>
                    onChange({
                      ...filters,
                      severities: toggleSeverity(filters.severities, sev),
                      page: 1,
                    })
                  }
                  className={clsx(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all',
                    isActive ? styles.active : styles.inactive
                  )}
                >
                  <span
                    className={clsx(
                      'h-1.5 w-1.5 rounded-full',
                      isActive ? styles.dot : 'bg-gray-600'
                    )}
                  />
                  {sev.charAt(0).toUpperCase() + sev.slice(1)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Divider */}
        <div className="hidden sm:block h-6 w-px bg-gray-700" />

        {/* Type filter */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-content-muted">
            Type
          </span>
          <select
            value={filters.type}
            onChange={(e) => onChange({ ...filters, type: e.target.value, page: 1 })}
            className="rounded-lg border border-border bg-gray-800 px-3 py-1.5 text-xs text-content focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500/30 transition-colors"
          >
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        {/* Divider */}
        <div className="hidden sm:block h-6 w-px bg-gray-700" />

        {/* Date range */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-content-muted">
            Range
          </span>
          <div className="flex items-center rounded-lg border border-border bg-gray-800 p-0.5">
            {DATE_RANGES.map((d) => (
              <button
                key={d.value}
                onClick={() => onChange({ ...filters, dateRange: d.value, page: 1 })}
                className={clsx(
                  'rounded-md px-3 py-1 text-xs font-medium transition-all',
                  filters.dateRange === d.value
                    ? 'bg-blue-600 text-content shadow-sm'
                    : 'text-content-secondary hover:text-white'
                )}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Clear filters */}
        {hasActiveFilters && (
          <button
            onClick={() =>
              onChange({ severities: [], type: '', dateRange: '24h', page: 1, search: '' })
            }
            className="text-[10px] font-medium text-content-muted hover:text-white transition-colors underline underline-offset-2"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Results + pagination row */}
      <div className="flex items-center justify-between border-t border-border pt-3">
        <p className="text-xs text-content-muted">
          <span className="font-medium text-content tabular-nums">{total}</span> alert
          {total !== 1 ? 's' : ''} found
        </p>
        <div className="flex items-center gap-2">
          <button
            disabled={filters.page <= 1}
            onClick={() => onChange({ ...filters, page: filters.page - 1 })}
            className="rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </button>
          <span className="text-xs text-content-secondary tabular-nums min-w-[80px] text-center">
            {filters.page} / {totalPages}
          </span>
          <button
            disabled={filters.page >= totalPages}
            onClick={() => onChange({ ...filters, page: filters.page + 1 })}
            className="rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
