'use client'

import clsx from 'clsx'
import { useAccountObservations } from './hooks/useAccounts'
import { formatRelativeTime } from './account.types'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

interface Props {
  accountId: string
}

const OBS_TYPE_COLORS: Record<string, string> = {
  post: 'bg-blue-700 text-blue-200',
  repost: 'bg-green-700 text-green-200',
  reply: 'bg-yellow-700 text-yellow-200',
  like: 'bg-pink-700 text-pink-200',
  follow: 'bg-purple-700 text-purple-200',
  mention: 'bg-cyan-700 text-cyan-200',
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text
  return text.slice(0, maxLen) + '...'
}

export function AccountObservationTimeline({ accountId }: Props) {
  const { data, isLoading, isError, refetch } = useAccountObservations(accountId)

  if (isLoading) {
    return (
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
        <h3 className="mb-3 text-sm font-medium text-gray-300">Recent Observations</h3>
        <LoadingSkeleton count={5} className="h-12" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-4 text-center">
        <p className="text-sm text-red-400">Failed to load observations.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded bg-gray-700 px-3 py-1 text-sm text-gray-300 hover:bg-gray-600"
        >
          Retry
        </button>
      </div>
    )
  }

  const observations = data?.data ?? []

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
      <h3 className="mb-3 text-sm font-medium text-gray-300">Recent Observations</h3>
      {observations.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500">No observations recorded.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Content</th>
                <th className="px-3 py-2 text-right">Likes</th>
                <th className="px-3 py-2 text-right">Reposts</th>
                <th className="px-3 py-2 text-right">Replies</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {observations.map((obs) => (
                <tr key={obs.id} className="hover:bg-gray-800/50">
                  <td className="whitespace-nowrap px-3 py-2 text-gray-400">
                    {formatRelativeTime(obs.observed_at)}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={clsx(
                        'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                        OBS_TYPE_COLORS[obs.obs_type] ?? 'bg-gray-700 text-gray-300',
                      )}
                    >
                      {obs.obs_type}
                    </span>
                  </td>
                  <td className="max-w-xs px-3 py-2 text-gray-300">
                    {truncateText(obs.text_excerpt ?? '', 80)}
                  </td>
                  <td className="px-3 py-2 text-right text-gray-400">
                    {(obs.likes ?? 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-right text-gray-400">
                    {(obs.reposts ?? 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-right text-gray-400">
                    {(obs.replies ?? 0).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
