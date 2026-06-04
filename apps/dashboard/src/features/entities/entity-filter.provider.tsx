'use client';

import { useCallback, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { useEntityGraph, useEntityList } from './hooks/use-entities';
import { EntityFilterContext, type EntityFilterContextValue } from './entity-filter.context';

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

  const entities = useMemo(() => listData?.items ?? [], [listData?.items]);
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
      search,
      searchInput,
      sort,
      order,
      entityType,
      minMentions,
      page,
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
