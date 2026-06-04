'use client';
/* eslint-disable react-hooks/exhaustive-deps -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { createContext, useContext, useState, useCallback, useMemo, type ReactNode } from 'react';
import { useInvestigationList, type Investigation } from '../hooks/use-investigations';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SortKey = 'created_at' | 'item_count' | 'severity';
export type SortOrder = 'asc' | 'desc';

const SEVERITY_RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };

export interface InvestigationListFilterState {
  search: string;
  statusFilter: string;
  severityFilter: string;
  sortKey: SortKey;
  sortOrder: SortOrder;
}

export interface InvestigationListFilterActions {
  setSearch: (v: string) => void;
  setStatusFilter: (v: string) => void;
  setSeverityFilter: (v: string) => void;
  setSortKey: (v: SortKey) => void;
  setSortOrder: (v: SortOrder) => void;
  resetFilters: () => void;
}

export interface InvestigationListDataState {
  investigations: Investigation[];
  allInvestigations: Investigation[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

type InvestigationListFilterContextValue = InvestigationListFilterState &
  InvestigationListFilterActions &
  InvestigationListDataState;

export const InvestigationListFilterContext =
  createContext<InvestigationListFilterContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function InvestigationListFilterProvider({ children }: { children: ReactNode }) {
  const { data: rawInvestigations, isLoading, isError, refetch } = useInvestigationList();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  const allInvestigations = rawInvestigations ?? [];

  const investigations = useMemo(() => {
    let filtered = allInvestigations;

    // Text search
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (inv) =>
          inv.name.toLowerCase().includes(q) ||
          (inv.description && inv.description.toLowerCase().includes(q)) ||
          (inv.tags && inv.tags.some((t) => t.toLowerCase().includes(q))) ||
          (inv.lead_analyst && inv.lead_analyst.toLowerCase().includes(q))
      );
    }

    // Status filter
    if (statusFilter) {
      filtered = filtered.filter((inv) => inv.status === statusFilter);
    }

    // Severity filter
    if (severityFilter) {
      filtered = filtered.filter((inv) => inv.severity === severityFilter);
    }

    // Sort
    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'created_at':
          cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          break;
        case 'item_count':
          cmp = a.item_count - b.item_count;
          break;
        case 'severity':
          cmp = (SEVERITY_RANK[a.severity] ?? 0) - (SEVERITY_RANK[b.severity] ?? 0);
          break;
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [allInvestigations, search, statusFilter, severityFilter, sortKey, sortOrder]);

  const resetFilters = useCallback(() => {
    setSearch('');
    setStatusFilter('');
    setSeverityFilter('');
    setSortKey('created_at');
    setSortOrder('desc');
  }, []);

  const value = useMemo<InvestigationListFilterContextValue>(
    () => ({
      // State
      search,
      statusFilter,
      severityFilter,
      sortKey,
      sortOrder,
      // Actions
      setSearch,
      setStatusFilter,
      setSeverityFilter,
      setSortKey,
      setSortOrder,
      resetFilters,
      // Data
      investigations,
      allInvestigations,
      isLoading,
      isError,
      refetch,
    }),
    [
      search,
      statusFilter,
      severityFilter,
      sortKey,
      sortOrder,
      resetFilters,
      investigations,
      allInvestigations,
      isLoading,
      isError,
      refetch,
    ]
  );

  return (
    <InvestigationListFilterContext.Provider value={value}>
      {children}
    </InvestigationListFilterContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useInvestigationListFilters(): InvestigationListFilterContextValue {
  const ctx = useContext(InvestigationListFilterContext);
  if (!ctx)
    throw new Error(
      'useInvestigationListFilters must be used inside <InvestigationListFilterProvider>'
    );
  return ctx;
}
