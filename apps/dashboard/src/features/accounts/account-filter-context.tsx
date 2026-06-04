/* eslint-disable max-lines, react-hooks/exhaustive-deps -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import {
  createContext,
  useContext,
  useState,
  useDeferredValue,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAccountList } from './hooks/use-accounts';
import type { Account } from './account.types';

// ---------------------------------------------------------------------------
// Filter state shape
// ---------------------------------------------------------------------------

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

type AccountFilterContextValue = AccountFilterState & AccountFilterActions & AccountDataState;

export const AccountFilterContext = createContext<AccountFilterContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function AccountFilterProvider({ children }: { children: ReactNode }) {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Network-graph ID filter from query params
  const filterIds = useMemo(() => {
    const idsParam = searchParams.get('ids');
    if (!idsParam) return null;
    const ids = idsParam
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    return ids.length > 0 ? new Set(ids) : null;
  }, [searchParams]);

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('coordination_score');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [minAutomation, setMinAutomation] = useState(0);
  const [minCoordination, setMinCoordination] = useState(0);
  const [platform, setPlatform] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'scatter'>('table');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  const fetchLimit = filterIds ? Math.max(200, filterIds.size * 2) : 20;

  const { data, isLoading, isError, refetch } = useAccountList({
    sort,
    order,
    page,
    limit: fetchLimit,
    min_automation_score: minAutomation,
    min_coordination_score: minCoordination,
    platform: platform || undefined,
    q: deferredSearch.trim() || undefined,
  });

  const { data: scatterData, isLoading: scatterLoading } = useAccountList({
    sort: 'coordination_score',
    order: 'desc',
    page: 1,
    limit: 500,
    platform: platform || undefined,
  });

  const rawAccounts = data?.items ?? [];
  const accounts = useMemo(() => {
    let filtered = rawAccounts;
    if (filterIds) {
      filtered = filtered.filter((a) => {
        const authorId = a.platform_author_id ?? '';
        return filterIds.has(authorId);
      });
    }
    if (!search.trim()) return filtered;
    const term = search.trim().toLowerCase();
    return filtered.filter((a) => {
      const pseudonym = (a.pseudonym ?? '').toLowerCase();
      const authorId = (a.platform_author_id ?? '').toLowerCase();
      return pseudonym.includes(term) || authorId.includes(term);
    });
  }, [rawAccounts, search, filterIds]);

  const scatterAccounts = scatterData?.items ?? accounts;

  const totalPages = data ? data.totalPages : 1;
  const totalAccounts = data?.total ?? 0;

  const handleSortChange = useCallback(
    (col: string) => {
      if (col === sort) {
        setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      } else {
        setSort(col);
        setOrder('desc');
      }
      setPage(1);
    },
    [sort]
  );

  const resetFilters = useCallback(() => {
    setMinAutomation(0);
    setMinCoordination(0);
    setPlatform('');
    setSearch('');
    setPage(1);
  }, []);

  const clearIdFilter = useCallback(() => {
    router.push('/accounts');
  }, [router]);

  // Wrap setters to reset page on filter changes
  const setMinAutomationAndReset = useCallback((v: number) => {
    setMinAutomation(v);
    setPage(1);
  }, []);
  const setMinCoordinationAndReset = useCallback((v: number) => {
    setMinCoordination(v);
    setPage(1);
  }, []);
  const setPlatformAndReset = useCallback((v: string) => {
    setPlatform(v);
    setPage(1);
  }, []);
  const setOrderAndReset = useCallback((v: 'asc' | 'desc') => {
    setOrder(v);
    setPage(1);
  }, []);
  const setSearchAndReset = useCallback((v: string) => {
    setSearch(v);
    setPage(1);
  }, []);

  const value = useMemo<AccountFilterContextValue>(
    () => ({
      // State
      search,
      sort,
      order,
      platform,
      minAutomation,
      minCoordination,
      viewMode,
      page,
      // Actions
      setSearch: setSearchAndReset,
      setSort,
      setOrder: setOrderAndReset,
      setPlatform: setPlatformAndReset,
      setMinAutomation: setMinAutomationAndReset,
      setMinCoordination: setMinCoordinationAndReset,
      setViewMode,
      setPage,
      handleSortChange,
      resetFilters,
      // Data
      accounts,
      scatterAccounts,
      totalPages,
      totalAccounts,
      isLoading,
      isError,
      scatterLoading,
      refetch,
      filterIds,
      clearIdFilter,
    }),
    [
      search,
      sort,
      order,
      platform,
      minAutomation,
      minCoordination,
      viewMode,
      page,
      setSearchAndReset,
      setOrderAndReset,
      setPlatformAndReset,
      setMinAutomationAndReset,
      setMinCoordinationAndReset,
      handleSortChange,
      resetFilters,
      accounts,
      scatterAccounts,
      totalPages,
      totalAccounts,
      isLoading,
      isError,
      scatterLoading,
      refetch,
      filterIds,
      clearIdFilter,
    ]
  );

  return <AccountFilterContext.Provider value={value}>{children}</AccountFilterContext.Provider>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAccountFilters(): AccountFilterContextValue {
  const ctx = useContext(AccountFilterContext);
  if (!ctx) throw new Error('useAccountFilters must be used inside <AccountFilterProvider>');
  return ctx;
}
