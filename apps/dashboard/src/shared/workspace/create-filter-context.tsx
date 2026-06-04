/* eslint-disable @typescript-eslint/no-explicit-any, max-lines, max-params -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Standard dissipate paginated API response envelope.
 * Server-paginated endpoints return this shape directly.
 */
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface FilterContextValue<TFilters extends Record<string, any>, TRow> {
  // Filter state
  filters: TFilters;
  setFilter: <K extends keyof TFilters>(key: K, value: TFilters[K]) => void;
  resetFilters: () => void;

  // Data
  data: TRow[];
  isLoading: boolean;
  isError: boolean;
  error: Error | undefined;
  retry: () => void;

  // Pagination
  page: number;
  totalPages: number;
  totalItems: number;
  setPage: (p: number) => void;

  // Sort
  sort: string;
  order: 'asc' | 'desc';
  setSort: (field: string) => void;
  setOrder: (order: 'asc' | 'desc') => void;
  handleSortChange: (field: string) => void;
}

// ---------------------------------------------------------------------------
// Server-paginated factory
// ---------------------------------------------------------------------------

export interface CreateFilterContextOptions<TFilters extends Record<string, any>, TRow> {
  queryKey: string;
  defaultFilters: TFilters;
  defaultSort: string;
  defaultOrder?: 'asc' | 'desc';
  pageSize?: number;
  /** API fetcher — returns paginated response */
  fetcher: (params: {
    filters: TFilters;
    sort: string;
    order: 'asc' | 'desc';
    page: number;
    limit: number;
  }) => Promise<PaginatedResponse<TRow>>;
  staleTime?: number;
}

// ---------------------------------------------------------------------------
// Client-filtered factory (API returns all items, filtering/sorting/pagination done client-side)
// ---------------------------------------------------------------------------

export interface CreateClientFilterContextOptions<TFilters extends Record<string, any>, TRow> {
  queryKey: string;
  defaultFilters: TFilters;
  defaultSort: string;
  defaultOrder?: 'asc' | 'desc';
  pageSize?: number;
  /** API fetcher — returns the standard paginated envelope. */
  fetcher: () => Promise<PaginatedResponse<TRow>>;
  /** Client-side filter predicate */
  filterFn?: (row: TRow, filters: TFilters) => boolean;
  /** Client-side sort comparator — return negative/zero/positive */
  sortFn?: (a: TRow, b: TRow, sort: string, order: 'asc' | 'desc') => number;
  staleTime?: number;
}

// ---------------------------------------------------------------------------
// Shared internal component
// ---------------------------------------------------------------------------

function useFilterState<TFilters extends Record<string, any>>(
  defaultFilters: TFilters,
  defaultSort: string,
  defaultOrder: 'asc' | 'desc'
) {
  const [filters, setFilters] = useState<TFilters>(defaultFilters);
  const [sort, setSort] = useState(defaultSort);
  const [order, setOrder] = useState<'asc' | 'desc'>(defaultOrder);
  const [page, setPage] = useState(1);

  const setFilter = useCallback(<K extends keyof TFilters>(key: K, value: TFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(defaultFilters);
    setSort(defaultSort);
    setOrder(defaultOrder);
    setPage(1);
  }, [defaultFilters, defaultSort, defaultOrder]);

  const handleSortChange = useCallback(
    (field: string) => {
      if (field === sort) {
        setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      } else {
        setSort(field);
        setOrder('desc');
      }
      setPage(1);
    },
    [sort]
  );

  return {
    filters,
    setFilter,
    resetFilters,
    sort,
    setSort,
    order,
    setOrder,
    handleSortChange,
    page,
    setPage,
  };
}

// ---------------------------------------------------------------------------
// Server-paginated factory
// ---------------------------------------------------------------------------

export function createFilterContext<TFilters extends Record<string, any>, TRow>(
  options: CreateFilterContextOptions<TFilters, TRow>
) {
  type CtxValue = FilterContextValue<TFilters, TRow>;
  const Context = createContext<CtxValue | null>(null);

  function Provider({ children }: { children: ReactNode }) {
    const state = useFilterState(
      options.defaultFilters,
      options.defaultSort,
      options.defaultOrder ?? 'desc'
    );
    const limit = options.pageSize ?? 25;

    const queryKey = useMemo(
      () => [
        options.queryKey,
        { filters: state.filters, sort: state.sort, order: state.order, page: state.page, limit },
      ],
      [state.filters, state.sort, state.order, state.page, limit]
    );

    const {
      data: response,
      isLoading,
      isError,
      error,
      refetch,
    } = useQuery({
      queryKey,
      queryFn: () =>
        options.fetcher({
          filters: state.filters,
          sort: state.sort,
          order: state.order,
          page: state.page,
          limit,
        }),
      staleTime: options.staleTime ?? 30_000,
    });

    const value: CtxValue = useMemo(
      () => ({
        ...state,
        data: response?.items ?? [],
        isLoading,
        isError,
        error: error as Error | undefined,
        retry: refetch,
        totalPages: response?.totalPages ?? 1,
        totalItems: response?.total ?? 0,
      }),
      [state, response, isLoading, isError, error, refetch]
    );

    return <Context.Provider value={value}>{children}</Context.Provider>;
  }

  function useFilters(): CtxValue {
    const ctx = useContext(Context);
    if (!ctx) throw new Error(`useFilters must be used within its Provider`);
    return ctx;
  }

  return { Context, Provider, useFilters };
}

// ---------------------------------------------------------------------------
// Client-filtered factory
// ---------------------------------------------------------------------------

function defaultSortFn<T>(a: T, b: T, sort: string, order: 'asc' | 'desc'): number {
  const va = (a as any)[sort];
  const vb = (b as any)[sort];
  const dir = order === 'asc' ? 1 : -1;
  if (va == null && vb == null) return 0;
  if (va == null) return 1;
  if (vb == null) return -1;
  return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
}

export function createClientFilterContext<TFilters extends Record<string, any>, TRow>(
  options: CreateClientFilterContextOptions<TFilters, TRow>
) {
  type CtxValue = FilterContextValue<TFilters, TRow>;
  const Context = createContext<CtxValue | null>(null);

  function Provider({ children }: { children: ReactNode }) {
    const state = useFilterState(
      options.defaultFilters,
      options.defaultSort,
      options.defaultOrder ?? 'desc'
    );
    const limit = options.pageSize ?? 50;

    const {
      data: envelope,
      isLoading,
      isError,
      error,
      refetch,
    } = useQuery({
      queryKey: [options.queryKey],
      queryFn: options.fetcher,
      staleTime: options.staleTime ?? 30_000,
    });

    const allItems = envelope?.items;

    const processed = useMemo(() => {
      if (!allItems) return { data: [], total: 0 };

      // Filter
      const filtered = options.filterFn
        ? allItems.filter((row) => options.filterFn!(row, state.filters))
        : allItems;

      // Sort
      const sortFn = options.sortFn ?? defaultSortFn;
      const sorted = [...filtered].sort((a, b) => sortFn(a, b, state.sort, state.order));

      // Paginate
      const start = (state.page - 1) * limit;
      const paged = sorted.slice(start, start + limit);

      return { data: paged, total: filtered.length, all: sorted };
    }, [allItems, state.filters, state.sort, state.order, state.page, limit]);

    const value: CtxValue = useMemo(
      () => ({
        ...state,
        data: processed.data,
        isLoading,
        isError,
        error: error as Error | undefined,
        retry: refetch,
        totalPages: Math.ceil(processed.total / limit) || 1,
        totalItems: processed.total,
      }),
      [state, processed, isLoading, isError, error, refetch, limit]
    );

    return <Context.Provider value={value}>{children}</Context.Provider>;
  }

  function useFilters(): CtxValue {
    const ctx = useContext(Context);
    if (!ctx) throw new Error(`useFilters must be used within its Provider`);
    return ctx;
  }

  return { Context, Provider, useFilters };
}
