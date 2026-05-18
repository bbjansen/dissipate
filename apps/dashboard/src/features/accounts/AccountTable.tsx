'use client'

import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import type { Account } from './account.types'
import { truncateHash, formatRelativeTime } from './account.types'

interface Props {
  accounts: Account[]
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  sort: string
  order: 'asc' | 'desc'
  onSortChange: (col: string) => void
}

function scoreColor(val: number): string {
  if (val > 0.6) return 'text-red-400'
  if (val > 0.3) return 'text-yellow-400'
  return 'text-green-400'
}

function platformBadge(platform: string): string {
  const map: Record<string, string> = {
    x_twitter: 'bg-sky-800 text-sky-200',
    reddit: 'bg-orange-800 text-orange-200',
    facebook: 'bg-blue-800 text-blue-200',
    instagram: 'bg-pink-800 text-pink-200',
    telegram: 'bg-cyan-800 text-cyan-200',
    youtube: 'bg-red-800 text-red-200',
  }
  return map[platform] ?? 'bg-gray-700 text-gray-300'
}

const COLUMNS = [
  { key: 'pseudonym', label: 'Pseudonym', sortable: false },
  { key: 'platform', label: 'Platform', sortable: false },
  { key: 'automation_score', label: 'Automation', sortable: true },
  { key: 'coordination_score', label: 'Coordination', sortable: true },
  { key: 'observation_count', label: 'Observations', sortable: true },
  { key: 'last_seen_at', label: 'Last Seen', sortable: true },
]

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
    <div>
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-900 text-xs uppercase text-gray-400">
            <tr>
              {COLUMNS.map((col) => (
                <th key={col.key} className="px-4 py-3">
                  {col.sortable ? (
                    <button
                      onClick={() => onSortChange(col.key)}
                      className="flex items-center gap-1 hover:text-white"
                    >
                      {col.label}
                      {sort === col.key && (
                        <span>{order === 'asc' ? ' ↑' : ' ↓'}</span>
                      )}
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {accounts.map((account) => (
              <tr
                key={account.id}
                onClick={() => router.push(`/accounts/${account.platform_author_id}`)}
                className="cursor-pointer bg-gray-950 hover:bg-gray-900"
              >
                <td className="px-4 py-3 font-mono text-sm text-white">
                  {truncateHash(account.pseudonym ?? account.platform_author_id)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={clsx(
                      'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                      platformBadge(account.platform),
                    )}
                  >
                    {account.platform.replace('_', ' ')}
                  </span>
                </td>
                <td className={clsx('px-4 py-3 font-medium', scoreColor(account.automation_score ?? 0))}>
                  {(account.automation_score ?? 0).toFixed(2)}
                </td>
                <td
                  className={clsx(
                    'px-4 py-3 font-medium',
                    scoreColor(account.coordination_score ?? 0),
                  )}
                >
                  {(account.coordination_score ?? 0).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-gray-300">
                  {account.observation_count.toLocaleString()}
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {formatRelativeTime(account.last_seen_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="rounded bg-gray-800 px-3 py-1.5 text-sm text-gray-300 hover:bg-gray-700 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-gray-400">
            Page {page} of {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="rounded bg-gray-800 px-3 py-1.5 text-sm text-gray-300 hover:bg-gray-700 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
