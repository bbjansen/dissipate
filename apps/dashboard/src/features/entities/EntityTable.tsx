'use client'

import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { ENTITY_TYPE_COLORS } from './EntityGraph'
import type { Entity } from './hooks/useEntities'
import { relativeTime, absoluteTime } from '@/shared/utils/time'

interface Props {
  entities: Entity[]
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  sort: string
  order: 'asc' | 'desc'
  onSortChange: (col: string) => void
  onResetSearch?: () => void
}

const COLUMNS = [
  { key: 'name', label: 'Name', sortable: true },
  { key: 'type', label: 'Type', sortable: true },
  { key: 'mention_count', label: 'Mentions', sortable: true },
  { key: 'first_seen_at', label: 'First Seen', sortable: true },
  { key: 'last_seen_at', label: 'Last Seen', sortable: true },
]

function formatTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Unknown'
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function EntityTable({
  entities,
  page,
  totalPages,
  onPageChange,
  sort,
  order,
  onSortChange,
  onResetSearch,
}: Props) {
  const router = useRouter()

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-surface-card text-xs uppercase tracking-wider text-content-muted sticky top-0 z-10">
            <tr>
              {COLUMNS.map((col) => (
                <th key={col.key} className="px-4 py-3">
                  {col.sortable ? (
                    <button
                      onClick={() => onSortChange(col.key)}
                      className="flex items-center gap-1.5 transition-colors hover:text-white"
                    >
                      {col.label}
                      {sort === col.key ? (
                        <span className="text-accent">{order === 'asc' ? ' \u2191' : ' \u2193'}</span>
                      ) : (
                        <span className="text-gray-700">\u2195</span>
                      )}
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/60">
            {entities.map((entity) => {
              const typeColor = ENTITY_TYPE_COLORS[entity.entity_type ?? entity.type ?? ''] ?? '#6b7280'
              return (
                <tr
                  key={entity.entity_id}
                  className="cursor-pointer transition-colors hover:bg-white/[0.04]"
                  onClick={() => router.push(`/entities/${encodeURIComponent(entity.entity_id)}` as any)}
                >
                  <td className="px-4 py-3">
                    <button
                      className="font-mono text-xs text-accent transition-colors hover:text-cyan-300 hover:underline"
                      onClick={(e) => {
                        e.stopPropagation()
                        router.push(`/entities/${encodeURIComponent(entity.entity_id)}` as any)
                      }}
                    >
                      {entity.name}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium text-content"
                      style={{ backgroundColor: typeColor + '30' }}
                    >
                      <span
                        className="inline-block h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: typeColor }}
                      />
                      <span style={{ color: typeColor }}>
                        {formatTypeLabel(entity.entity_type ?? entity.type)}
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono tabular-nums text-xs text-content">
                      {entity.mention_count.toLocaleString()}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-content-muted" title={absoluteTime(entity.first_seen_at)}>
                    {relativeTime(entity.first_seen_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-content-muted" title={absoluteTime(entity.last_seen_at)}>
                    {relativeTime(entity.last_seen_at)}
                  </td>
                </tr>
              )
            })}

            {entities.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center">
                  <p className="text-xs text-content-muted">No entities match the current filters.</p>
                  {onResetSearch && (
                    <button
                      onClick={onResetSearch}
                      className="mt-3 rounded-lg border border-border bg-gray-800 px-4 py-1.5 text-xs font-medium text-content transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white"
                    >
                      Reset search
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <button
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="rounded-lg border border-border bg-gray-800/60 px-4 py-1.5 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-30"
          >
            Previous
          </button>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
              let pageNum: number
              if (totalPages <= 7) {
                pageNum = i + 1
              } else if (page <= 4) {
                pageNum = i + 1
              } else if (page >= totalPages - 3) {
                pageNum = totalPages - 6 + i
              } else {
                pageNum = page - 3 + i
              }
              return (
                <button
                  key={pageNum}
                  onClick={() => onPageChange(pageNum)}
                  className={clsx(
                    'flex h-8 w-8 items-center justify-center rounded-lg text-xs font-medium transition-colors',
                    pageNum === page
                      ? 'bg-cyan-600/30 text-cyan-300 ring-1 ring-cyan-500/50'
                      : 'text-content-secondary hover:bg-white/[0.04] hover:text-white',
                  )}
                >
                  {pageNum}
                </button>
              )
            })}
          </div>
          <button
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="rounded-lg border border-border bg-gray-800/60 px-4 py-1.5 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-30"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
