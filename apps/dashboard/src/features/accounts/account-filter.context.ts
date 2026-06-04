'use client';

import { createContext } from 'react';
import type { Account } from './account.types';

export interface AccountFilterState {
  search: string;
  sort: string;
  order: 'asc' | 'desc';
  platform: string;
  minAutomation: number;
  minCoordination: number;
  viewMode: 'table' | 'scatter';
  page: number;
}

export interface AccountFilterActions {
  setSearch: (v: string) => void;
  setSort: (v: string) => void;
  setOrder: (v: 'asc' | 'desc') => void;
  setPlatform: (v: string) => void;
  setMinAutomation: (v: number) => void;
  setMinCoordination: (v: number) => void;
  setViewMode: (v: 'table' | 'scatter') => void;
  setPage: (v: number) => void;
  handleSortChange: (col: string) => void;
  resetFilters: () => void;
}

export interface AccountDataState {
  accounts: Account[];
  scatterAccounts: Account[];
  totalPages: number;
  totalAccounts: number;
  isLoading: boolean;
  isError: boolean;
  scatterLoading: boolean;
  refetch: () => void;
  filterIds: Set<string> | null;
  clearIdFilter: () => void;
}

export type AccountFilterContextValue = AccountFilterState &
  AccountFilterActions &
  AccountDataState;

export const AccountFilterContext = createContext<AccountFilterContextValue | null>(null);
