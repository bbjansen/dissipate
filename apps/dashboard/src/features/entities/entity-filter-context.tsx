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
import { useEntityList, useEntityGraph } from './hooks/use-entities';
import type { Entity, EntityGraphResponse } from './hooks/use-entities';

// ---------------------------------------------------------------------------
// Filter state shape
// ---------------------------------------------------------------------------

export interface EntityFilterState {
  search: string;
  searchInput: string;
  sort: string;
  order: 'asc' | 'desc';
  entityType: string;
  minMentions: number;
  page: number;
}

export interface EntityFilterActions {
  setSearch: (v: string) => void;
  setSearchInput: (v: string) => void;
  setSort: (v: string) => void;
  setOrder: (v: 'asc' | 'desc') => void;
  setEntityType: (v: string) => void;
  setMinMentions: (v: number) => void;
  setPage: (v: number) => void;
  handleSortChange: (col: string) => void;
  handleSearchSubmit: (e: React.FormEvent) => void;
  resetFilters: () => void;
}

export interface EntityDataState {
  entities: Entity[];
  graphData: EntityGraphResponse | undefined;
  totalPages: number;
  totalEntities: number;
  totalMentions: number;
  topType: string;
  isLoading: boolean;
  isError: boolean;
  graphLoading: boolean;
  refetch: () => void;
}

type EntityFilterContextValue = EntityFilterState & EntityFilterActions & EntityDataState;

export const EntityFilterContext = createContext<EntityFilterContextValue | null>(null);

// ---------------------------------------------------------------------------
// Entity types constant
// ---------------------------------------------------------------------------

export const ENTITY_TYPES = [
  { value: '', label: 'All Types' },
  { value: 'person', label: 'Person' },
  { value: 'organization', label: 'Organization' },
  { value: 'country', label: 'Country' },
  { value: 'region', label: 'Region' },
  { value: 'political_bloc', label: 'Political Bloc' },
  { value: 'narrative', label: 'Narrative' },
  { value: 'event', label: 'Event' },
  { value: 'topic', label: 'Topic' },
  { value: 'technology', label: 'Technology' },
  { value: 'media', label: 'Media' },
];

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function EntityFilterProvider({ children }: { children: ReactNode }) {
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('mention_count');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [entityType, setEntityType] = useState('');
  const [minMentions, setMinMentions] = useState(1);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const deferredSearch = useDeferredValue(search);

  const {
    data: listData,
    isLoading,
    isError,
    refetch,
  } = useEntityList({
    page,
    limit: 20,
    sort,
    order,
    type: entityType || undefined,
    min_mentions: minMentions > 1 ? minMentions : undefined,
    search: deferredSearch || undefined,
  });

  const { data: graphData, isLoading: graphLoading } = useEntityGraph({
    type: entityType || undefined,
    min_mentions: minMentions > 1 ? minMentions : undefined,
    limit: 200,
  });

  const entities = listData?.items ?? [];
  const totalPages = listData?.totalPages ?? 1;
  const totalEntities = listData?.total ?? 0;

  const stats = useMemo(() => {
    const totalMentions = entities.reduce((sum, e) => sum + e.mention_count, 0);
    const typeCounts = new Map<string, number>();
    for (const e of entities) {
      const t = e.entity_type ?? e.type;
      if (t) typeCounts.set(t, (typeCounts.get(t) ?? 0) + 1);
    }
    let topType = '--';
    let topTypeCount = 0;
    for (const [type, count] of typeCounts) {
      if (count > topTypeCount && type) {
        topType = type.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
        topTypeCount = count;
      }
    }
    return { totalMentions, topType };
  }, [entities]);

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

  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      setSearch(searchInput);
      setPage(1);
    },
    [searchInput]
  );

  const resetFilters = useCallback(() => {
    setEntityType('');
    setMinMentions(1);
    setSearch('');
    setSearchInput('');
    setPage(1);
  }, []);

  // Wrap setters to reset page on filter changes
  const setEntityTypeAndReset = useCallback((v: string) => {
    setEntityType(v);
    setPage(1);
  }, []);
  const setMinMentionsAndReset = useCallback((v: number) => {
    setMinMentions(v);
    setPage(1);
  }, []);
  const setOrderAndReset = useCallback((v: 'asc' | 'desc') => {
    setOrder(v);
    setPage(1);
  }, []);

  const value = useMemo<EntityFilterContextValue>(
    () => ({
      // State
      search,
      searchInput,
      sort,
      order,
      entityType,
      minMentions,
      page,
      // Actions
      setSearch,
      setSearchInput,
      setSort,
      setOrder: setOrderAndReset,
      setEntityType: setEntityTypeAndReset,
      setMinMentions: setMinMentionsAndReset,
      setPage,
      handleSortChange,
      handleSearchSubmit,
      resetFilters,
      // Data
      entities,
      graphData,
      totalPages,
      totalEntities,
      totalMentions: stats.totalMentions,
      topType: stats.topType,
      isLoading,
      isError,
      graphLoading,
      refetch,
    }),
    [
      search,
      searchInput,
      sort,
      order,
      entityType,
      minMentions,
      page,
      setOrderAndReset,
      setEntityTypeAndReset,
      setMinMentionsAndReset,
      handleSortChange,
      handleSearchSubmit,
      resetFilters,
      entities,
      graphData,
      totalPages,
      totalEntities,
      stats.totalMentions,
      stats.topType,
      isLoading,
      isError,
      graphLoading,
      refetch,
    ]
  );

  return <EntityFilterContext.Provider value={value}>{children}</EntityFilterContext.Provider>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useEntityFilters(): EntityFilterContextValue {
  const ctx = useContext(EntityFilterContext);
  if (!ctx) throw new Error('useEntityFilters must be used inside <EntityFilterProvider>');
  return ctx;
}
