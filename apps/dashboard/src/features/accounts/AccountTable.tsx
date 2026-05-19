'use client'

import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import type { Account } from './account.types'
import { truncateHash, formatRelativeTime, getThreatLevel, THREAT_COLORS, PLATFORM_BADGES } from './account.types'

interface Props {
  accounts: Account[]
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  sort: string
  order: 'asc' | 'desc'
  onSortChange: (col: string) => void
}

function scoreBarColor(val: number): string {
  if (val >= 0.8) return 'bg-red-500'
  if (val >= 0.6) return 'bg-amber-500'
  if (val >= 0.3) return 'bg-yellow-500'
  return 'bg-emerald-500'
}

function scoreTextColor(val: number): string {
  if (val >= 0.8) return 'text-red-400'
  if (val >= 0.6) return 'text-amber-400'
  if (val >= 0.3) return 'text-yellow-400'
  return 'text-emerald-400'
}

function formatPlatformLabel(p: string): string {
  return p.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

const COLUMNS = [
  { key: 'pseudonym', label: 'Pseudonym', sortable: false },
  { key: 'platform', label: 'Platform', sortable: false },
  { key: 'automation_score', label: 'Automation', sortable: true },
  { key: 'coordination_score', label: 'Coordination', sortable: true },
  { key: 'observation_count', label: 'Observations', sortable: true },
  { key: 'last_seen_at', label: 'Last Seen', sortable: true },
]

function ScoreProgressBar({ value }: { value: number }) {
  const safeValue = Number.isFinite(value) ? value : 0
  return (
    <div className="flex items-center gap-2">
      <div className="w-16 overflow-hidden rounded-full bg-gray-800" style={{ height: '1.5px' }}>
        <div
          className={clsx('h-full rounded-full transition-all', scoreBarColor(safeValue))}
          style={{ width: `${Math.min(safeValue * 100, 100)}%` }}
        />
      </div>
      <span className={clsx('font-mono tabular-nums text-xs font-semibold', scoreTextColor(safeValue))}>
        {safeValue.toFixed(2)}
      </span>
    </div>
  )
}

export function AccountTable({
  accounts,
  page,
  totalPages,
  onPageChange,
  sort,
  order,
  onSortChange,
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
            {accounts.map((account) => {
              const threat = getThreatLevel(account)
              const colors = THREAT_COLORS[threat]
              const badge = PLATFORM_BADGES[account.platform] ?? { bg: 'bg-gray-800', text: 'text-content', dot: 'bg-gray-500' }

              return (
                <tr
                  key={account.id}
                  className={clsx(
                    'cursor-pointer transition-colors',
                    colors.row,
                    'hover:bg-white/[0.04]',
                    threat === 'critical' && 'border-l-2 border-l-red-500',
                    threat === 'elevated' && 'border-l-2 border-l-amber-500',
                  )}
                  onClick={() => router.push(`/accounts/${account.platform_author_id}`)}
                >
                  <td className="px-4 py-3">
                    <button
                      className="font-mono text-xs text-accent transition-colors hover:text-cyan-300 hover:underline"
                      onClick={(e) => {
                        e.stopPropagation()
                        router.push(`/accounts/${account.platform_author_id}`)
                      }}
                    >
                      {truncateHash(account.pseudonym ?? account.platform_author_id)}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={clsx(
                        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                        badge.bg,
                        badge.text,
                      )}
                    >
                      <span className={clsx('inline-block h-1.5 w-1.5 rounded-full', badge.dot)} />
                      {formatPlatformLabel(account.platform)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <ScoreProgressBar value={account.automation_score ?? 0} />
                  </td>
                  <td className="px-4 py-3">
                    <ScoreProgressBar value={account.coordination_score ?? 0} />
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono tabular-nums text-xs text-content">
                      {account.observation_count.toLocaleString()}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-content-muted">
                    {formatRelativeTime(account.last_seen_at)}
                  </td>
                </tr>
              )
            })}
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
