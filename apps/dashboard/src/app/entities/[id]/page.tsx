'use client'

import { useParams, useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import {
  useEntityDetail,
  useEntityCoOccurrences,
  useEntityAccounts,
} from '@/features/entities/hooks/useEntities'
import { ENTITY_TYPE_COLORS } from '@/features/entities/EntityGraph'
import { EntityMentionChart } from '@/features/entities/EntityMentionChart'
import { EntityPlatformBreakdown } from '@/features/entities/EntityPlatformBreakdown'
import { EntityTagCloud } from '@/features/entities/EntityTagCloud'

const EntityCoOccurrenceGraph = dynamic(
  () =>
    import('@/features/entities/EntityCoOccurrenceGraph').then(
      (mod) => mod.EntityCoOccurrenceGraph,
    ),
  { ssr: false, loading: () => <div className="h-[420px] animate-pulse rounded-xl bg-gray-800/50" /> },
)

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '--'
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Unknown'
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

const PLATFORM_COLORS: Record<string, string> = {
  twitter: '#1d9bf0',
  x: '#1d9bf0',
  facebook: '#1877f2',
  instagram: '#e4405f',
  reddit: '#ff4500',
  telegram: '#26a5e4',
  tiktok: '#ff0050',
  youtube: '#ff0000',
  mastodon: '#6364ff',
  threads: '#000000',
}

export default function EntityDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const decodedId = decodeURIComponent(id)

  const { data: entity, isLoading, isError, refetch } = useEntityDetail(decodedId)
  const { data: coOccurrences, isLoading: coocLoading } = useEntityCoOccurrences(decodedId)
  const { data: accounts, isLoading: accountsLoading } = useEntityAccounts(decodedId)

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-xl bg-gray-800/50" />
        ))}
      </div>
    )
  }

  if (isError || !entity) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-900/30">
            <svg className="h-6 w-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <p className="text-sm text-red-400">Entity not found or failed to load.</p>
          <div className="mt-3 flex justify-center gap-3">
            <button
              onClick={() => refetch()}
              className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
            >
              Retry
            </button>
            <button
              onClick={() => router.push('/entities')}
              className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700"
            >
              Back to Explorer
            </button>
          </div>
        </div>
      </div>
    )
  }

  const typeColor = (entity.type ? ENTITY_TYPE_COLORS[entity.type] : undefined) ?? '#6b7280'

  return (
    <div className="space-y-6 p-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => router.push('/entities')}
          className="group flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-300"
        >
          <svg className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Entity Explorer
        </button>
        <span className="text-gray-700">/</span>
        <span className="text-sm text-gray-400 truncate max-w-xs">
          {entity.name}
        </span>
      </div>

      {/* Entity header card */}
      <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-xl"
              style={{ backgroundColor: typeColor + '20', borderColor: typeColor + '40', borderWidth: 1 }}
            >
              <svg
                className="h-6 w-6"
                style={{ color: typeColor }}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
                <line x1="12" y1="22" x2="12" y2="15.5" />
                <polyline points="22 8.5 12 15.5 2 8.5" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{entity.name}</h1>
              <div className="mt-1 flex items-center gap-3">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
                  style={{ backgroundColor: typeColor + '25', color: typeColor }}
                >
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: typeColor }}
                  />
                  {formatTypeLabel(entity.type)}
                </span>
                {entity.description && (
                  <span className="text-xs text-gray-500">{entity.description}</span>
                )}
              </div>
            </div>
          </div>

          {/* Stat chips */}
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-1.5 text-center">
              <span className="block font-mono text-lg font-bold text-cyan-400">
                {entity.mention_count.toLocaleString()}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-gray-500">Mentions</span>
            </div>
            <div className="rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-1.5 text-center">
              <span className="block text-xs font-medium text-gray-300">
                {formatDate(entity.first_seen_at)}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-gray-500">First Seen</span>
            </div>
            <div className="rounded-lg border border-gray-800 bg-gray-900/60 px-3 py-1.5 text-center">
              <span className="block text-xs font-medium text-gray-300">
                {formatDate(entity.last_seen_at)}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-gray-500">Last Seen</span>
            </div>
          </div>
        </div>

        {/* Aliases */}
        {entity.aliases && entity.aliases.length > 0 && (
          <div className="mt-4 border-t border-gray-800/60 pt-3">
            <span className="text-[10px] font-medium uppercase tracking-widest text-gray-600">Aliases</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {entity.aliases.map((alias) => (
                <span
                  key={alias}
                  className="rounded-md bg-gray-800/80 px-2 py-0.5 font-mono text-xs text-gray-400"
                >
                  {alias}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Row 1: Co-occurring entities table + graph side by side */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Co-occurrences list — for quickly clicking through the network */}
        <div className="rounded-xl border border-gray-800 bg-gray-900/50">
          <div className="border-b border-gray-800/60 px-5 py-3">
            <div className="flex items-center gap-2">
              <svg className="h-4 w-4 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
              <h2 className="text-sm font-semibold text-gray-200">Co-occurring Entities</h2>
              {coOccurrences && (
                <span className="ml-auto rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-mono text-gray-400">
                  {coOccurrences.length}
                </span>
              )}
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {coocLoading ? (
              <div className="p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="mb-2 h-10 animate-pulse rounded-lg bg-gray-800/40" />
                ))}
              </div>
            ) : coOccurrences && coOccurrences.length > 0 ? (
              <div className="divide-y divide-gray-800/40">
                {coOccurrences.map((cooc) => {
                  const coocColor = ENTITY_TYPE_COLORS[cooc.entity_type] ?? '#6b7280'
                  return (
                    <button
                      key={cooc.entity_id}
                      onClick={() => router.push(`/entities/${encodeURIComponent(cooc.entity_id)}`)}
                      className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-gray-800/50"
                    >
                      <span
                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: coocColor }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-200">
                          {cooc.name ?? cooc.entity_name}
                        </p>
                        <span
                          className="text-[10px] font-medium uppercase tracking-wide"
                          style={{ color: coocColor }}
                        >
                          {formatTypeLabel(cooc.entity_type)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-mono text-sm font-semibold text-amber-400">
                          {cooc.co_occurrence_count.toLocaleString()}
                        </span>
                        <span className="block text-[10px] text-gray-600">co-occurrences</span>
                      </div>
                      <svg className="h-4 w-4 shrink-0 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="flex h-32 items-center justify-center text-sm text-gray-600">
                No co-occurring entities found
              </div>
            )}
          </div>
        </div>

        {/* Co-occurrence graph */}
        {coOccurrences && coOccurrences.length > 0 ? (
          <EntityCoOccurrenceGraph
            entityId={decodedId}
            entityName={entity.name}
            entityType={entity.entity_type ?? entity.type ?? ''}
            coOccurrences={coOccurrences}
          />
        ) : (
          <div className="flex h-64 items-center justify-center rounded-xl border border-gray-800 bg-gray-900/50 text-sm text-gray-600">
            No co-occurrence data to visualize
          </div>
        )}
      </div>

      {/* Row 2: Mention chart (full width) */}
      {coOccurrences && coOccurrences.length > 0 && (
        <EntityMentionChart coOccurrences={coOccurrences} />
      )}

      {/* Row 3: Tag cloud + Platform breakdown + Accounts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {coOccurrences && coOccurrences.length > 0 && (
          <EntityTagCloud coOccurrences={coOccurrences} />
        )}

        <div className="space-y-6">
          {accounts && accounts.length > 0 && (
            <EntityPlatformBreakdown accounts={accounts} />
          )}

          {/* Accounts panel */}
          <div className="rounded-xl border border-gray-800 bg-gray-900/50">
          <div className="border-b border-gray-800/60 px-5 py-3">
            <div className="flex items-center gap-2">
              <svg className="h-4 w-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <h2 className="text-sm font-semibold text-gray-200">Top Mentioning Accounts</h2>
              {accounts && (
                <span className="ml-auto rounded-full bg-gray-800 px-2 py-0.5 text-[10px] font-mono text-gray-400">
                  {accounts.length}
                </span>
              )}
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {accountsLoading ? (
              <div className="p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="mb-2 h-10 animate-pulse rounded-lg bg-gray-800/40" />
                ))}
              </div>
            ) : accounts && accounts.length > 0 ? (
              <div className="divide-y divide-gray-800/40">
                {accounts.map((acct) => {
                  const platformColor = PLATFORM_COLORS[acct.platform.toLowerCase()] ?? '#6b7280'
                  return (
                    <button
                      key={acct.platform_author_id}
                      onClick={() => router.push(`/accounts/${encodeURIComponent(acct.platform_author_id)}`)}
                      className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-gray-800/50"
                    >
                      <span
                        className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white"
                        style={{ backgroundColor: platformColor }}
                      >
                        {acct.platform}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-sm text-cyan-400">
                          {acct.pseudonym ?? acct.platform_author_id}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="font-mono text-sm font-semibold text-gray-300">
                          {acct.mention_count.toLocaleString()}
                        </span>
                        <span className="block text-[10px] text-gray-600">mentions</span>
                      </div>
                      <svg className="h-4 w-4 shrink-0 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="flex h-32 items-center justify-center text-sm text-gray-600">
                No associated accounts found
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  )
}
