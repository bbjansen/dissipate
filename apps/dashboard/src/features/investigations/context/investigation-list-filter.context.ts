'use client';

import { createContext } from 'react';
import type { Investigation } from '../hooks/use-investigations';

export type SortKey = 'created_at' | 'item_count' | 'severity';
export type SortOrder = 'asc' | 'desc';

export const SEVERITY_RANK: Record<string, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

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

export type InvestigationListFilterContextValue = InvestigationListFilterState &
  InvestigationListFilterActions &
  InvestigationListDataState;

export const InvestigationListFilterContext =
  createContext<InvestigationListFilterContextValue | null>(null);
