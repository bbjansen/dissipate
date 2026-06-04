'use client';

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useInvestigationList } from '../hooks/use-investigations';
import {
  InvestigationListFilterContext,
  SEVERITY_RANK,
  type InvestigationListFilterContextValue,
  type SortKey,
  type SortOrder,
} from './investigation-list-filter.context';

export function InvestigationListFilterProvider({ children }: { children: ReactNode }) {
  const { data: rawInvestigations, isLoading, isError, refetch } = useInvestigationList();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  // Stable identity so downstream useMemo deps don't churn on every render
  const allInvestigations = useMemo(() => rawInvestigations ?? [], [rawInvestigations]);

  const investigations = useMemo(() => {
    let filtered = allInvestigations;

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

    if (statusFilter) {
      filtered = filtered.filter((inv) => inv.status === statusFilter);
    }

    if (severityFilter) {
      filtered = filtered.filter((inv) => inv.severity === severityFilter);
    }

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
      search,
      statusFilter,
      severityFilter,
      sortKey,
      sortOrder,
      setSearch,
      setStatusFilter,
      setSeverityFilter,
      setSortKey,
      setSortOrder,
      resetFilters,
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
