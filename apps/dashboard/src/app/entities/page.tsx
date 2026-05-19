'use client'

import { useState, useMemo, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { useEntityList, useEntityGraph } from '@/features/entities/hooks/useEntities'
import { EntityTable } from '@/features/entities/EntityTable'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'
import { SaveViewButton } from '@/shared/components/SaveViewButton'

const EntityGraphInner = dynamic(
  () =>
    import('@/features/entities/EntityGraph').then((mod) => mod.EntityGraphInner),
  { ssr: false },
)

const ENTITY_TYPES = [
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
]

export default function EntitiesPage() {
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('mention_count')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [entityType, setEntityType] = useState('')
  const [minMentions, setMinMentions] = useState(1)
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')

  const { data: listData, isLoading: listLoading, isError: listError, refetch } = useEntityList({
    page,
    limit: 20,
    sort,
    order,
    type: entityType || undefined,
    min_mentions: minMentions > 1 ? minMentions : undefined,
    search: search || undefined,
  })

  const { data: graphData, isLoading: graphLoading } = useEntityGraph({
    type: entityType || undefined,
    min_mentions: minMentions > 1 ? minMentions : undefined,
    limit: 200,
  })

  const entities = listData?.data ?? []
  const totalPages = listData?.meta ? Math.ceil(listData.meta.total / listData.meta.limit) : 1
  const totalEntities = listData?.meta?.total ?? 0

  const stats = useMemo(() => {
    const totalMentions = entities.reduce((sum, e) => sum + e.mention_count, 0)
    const typeCounts = new Map<string, number>()
    for (const e of entities) {
      const t = e.entity_type ?? e.type
      if (t) typeCounts.set(t, (typeCounts.get(t) ?? 0) + 1)
    }
    let topType = '--'
    let topTypeCount = 0
    for (const [type, count] of typeCounts) {
      if (count > topTypeCount && type) {
        topType = type.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
        topTypeCount = count
      }
    }
    return { totalMentions, topType }
  }, [entities])

  function handleSortChange(col: string) {
    if (col === sort) {
      setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSort(col)
      setOrder('desc')
    }
    setPage(1)
  }

  const getFilters = useCallback(() => {
    const result: Record<string, string> = {}
    if (entityType) result.type = entityType
    if (minMentions > 1) result.min_mentions = String(minMentions)
    if (search) result.search = search
    if (sort !== 'mention_count') result.sort = sort
    if (order !== 'desc') result.order = order
    return result
  }, [entityType, minMentions, search, sort, order])

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSearch(searchInput)
    setPage(1)
  }

  if (listError) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-900/30">
            <svg className="h-6 w-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <p className="text-sm text-red-400">Failed to load entities.</p>
          <button
            onClick={() => refetch()}
            className="mt-3 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header bar */}
      <div className="shrink-0 border-b border-gray-800/50 bg-gray-950/80 px-6 py-4 backdrop-blur-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-500/10 border border-purple-500/20">
              <svg
                className="h-4 w-4 text-purple-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
                <line x1="12" y1="22" x2="12" y2="15.5" />
                <polyline points="22 8.5 12 15.5 2 8.5" />
              </svg>
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Entity Explorer</h1>
              <p className="text-xs text-gray-500">
                Digital assets, subjects, and targets across the observation network
              </p>
            </div>
          </div>

          {/* Stats badges */}
          {!listLoading && (
            <div className="flex items-center gap-3">
              <div className="rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-1.5 text-center">
                <span className="block font-mono text-lg font-bold text-white">{totalEntities.toLocaleString()}</span>
                <span className="text-[10px] uppercase tracking-wider text-gray-500">Total Entities</span>
              </div>
              <div className="rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-1.5 text-center">
                <span className="block font-mono text-lg font-bold text-cyan-400">{stats.totalMentions.toLocaleString()}</span>
                <span className="text-[10px] uppercase tracking-wider text-gray-500">Total Mentions</span>
              </div>
              <div className="rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-1.5 text-center">
                <span className="block font-mono text-lg font-bold text-purple-400">{stats.topType}</span>
                <span className="text-[10px] uppercase tracking-wider text-gray-500">Top Type</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Filters bar */}
      <div className="shrink-0 border-b border-gray-800/40 bg-gray-950/60 px-6 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <SaveViewButton page="/entities" getFilters={getFilters} />
          {/* Entity type dropdown */}
          <div className="flex items-center gap-2">
            <label htmlFor="entity-type-filter" className="text-[11px] font-medium uppercase tracking-wider text-gray-500">
              Type
            </label>
            <select
              id="entity-type-filter"
              value={entityType}
              onChange={(e) => { setEntityType(e.target.value); setPage(1) }}
              className="rounded-lg border border-gray-700 bg-gray-800/80 px-3 py-1.5 text-xs text-gray-300 outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30"
            >
              {ENTITY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>

          {/* Min mentions slider */}
          <div className="flex items-center gap-2">
            <label htmlFor="min-mentions-slider" className="text-[11px] font-medium uppercase tracking-wider text-gray-500">
              Min Mentions
            </label>
            <input
              id="min-mentions-slider"
              type="range"
              min={1}
              max={100}
              value={minMentions}
              onChange={(e) => { setMinMentions(Number(e.target.value)); setPage(1) }}
              className="h-1.5 w-24 cursor-pointer appearance-none rounded-full bg-gray-700 accent-cyan-500"
            />
            <span className="min-w-[2rem] text-right font-mono text-xs text-gray-400">
              {minMentions}
            </span>
          </div>

          {/* Search */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <label htmlFor="entity-search" className="text-[11px] font-medium uppercase tracking-wider text-gray-500">
              Search
            </label>
            <div className="relative">
              <input
                id="entity-search"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Entity name..."
                className="w-48 rounded-lg border border-gray-700 bg-gray-800/80 px-3 py-1.5 pr-8 text-xs text-gray-300 placeholder-gray-600 outline-none transition-colors focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30"
              />
              <button
                type="submit"
                className="absolute inset-y-0 right-0 flex items-center px-2 text-gray-500 transition-colors hover:text-gray-300"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </button>
            </div>
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); setSearchInput(''); setPage(1) }}
                className="rounded-md bg-gray-800 px-2 py-1 text-[10px] text-gray-400 transition-colors hover:bg-gray-700 hover:text-gray-300"
              >
                Clear
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Main content: two-panel layout */}
      {listLoading ? (
        <div className="flex-1 overflow-auto p-6">
          <div className="space-y-6">
            <LoadingSkeleton count={1} className="h-80" />
            <LoadingSkeleton count={8} className="h-12" />
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Graph panel (60%) */}
          <div className="h-80 border-b border-gray-800/40 lg:h-auto lg:w-[60%] lg:border-b-0 lg:border-r">
            {graphLoading ? (
              <div className="flex h-full items-center justify-center">
                <svg
                  className="h-8 w-8 animate-spin text-cyan-500/60"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
            ) : graphData ? (
              <EntityGraphInner data={graphData} />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-gray-600">
                No graph data available
              </div>
            )}
          </div>

          {/* Table panel (40%) */}
          <div className="min-h-0 flex-1 overflow-auto p-4 lg:w-[40%]">
            <EntityTable
              entities={entities}
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
              sort={sort}
              order={order}
              onSortChange={handleSortChange}
              onResetSearch={() => { setSearch(''); setSearchInput(''); setEntityType(''); setMinMentions(1); setPage(1) }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
