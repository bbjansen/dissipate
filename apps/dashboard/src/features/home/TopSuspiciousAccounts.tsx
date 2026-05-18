'use client'

import Link from 'next/link'
import type { Route } from 'next'
import { useTopSuspiciousAccounts } from './hooks/useStats'

function truncateHash(hash: string | null | undefined, len = 8): string {
  if (!hash) return '—'
  if (hash.length <= len * 2 + 3) return hash
  return `${hash.slice(0, len)}...${hash.slice(-len)}`
}

export function TopSuspiciousAccounts() {
  const { data, isLoading, isError } = useTopSuspiciousAccounts()

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Top Suspicious Accounts</h2>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-gray-800" />
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
        <h2 className="text-sm font-medium text-gray-400 mb-4">Top Suspicious Accounts</h2>
        <p className="text-sm text-red-400">Failed to load accounts.</p>
      </div>
    )
  }

  const accounts = data ?? []

  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 p-5">
      <h2 className="text-sm font-medium text-gray-400 mb-4">Top Suspicious Accounts</h2>
      {accounts.length === 0 ? (
        <p className="text-sm text-gray-500">No accounts found.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-left text-xs text-gray-500">
              <th className="pb-2 font-medium">Pseudonym</th>
              <th className="pb-2 font-medium">Platform</th>
              <th className="pb-2 font-medium text-right">Coord. Score</th>
              <th className="pb-2 font-medium text-right">Observations</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr key={account.platform_author_id} className="border-b border-gray-800/50 last:border-0">
                <td className="py-2">
                  <Link
                    href={`/accounts/${account.platform_author_id}` as Route}
                    className="font-mono text-blue-400 hover:text-blue-300 hover:underline"
                  >
                    {truncateHash(account.platform_author_id)}
                  </Link>
                </td>
                <td className="py-2 text-gray-300">{account.platform}</td>
                <td className="py-2 text-right">
                  <span className={
                    (account.coordination_score ?? 0) >= 0.8
                      ? 'text-red-400 font-semibold'
                      : (account.coordination_score ?? 0) >= 0.5
                        ? 'text-yellow-400'
                        : 'text-gray-300'
                  }>
                    {((account.coordination_score ?? 0) * 100).toFixed(0)}%
                  </span>
                </td>
                <td className="py-2 text-right text-gray-300">
                  {account.observation_count.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
