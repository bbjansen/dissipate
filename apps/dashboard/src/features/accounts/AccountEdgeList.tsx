'use client'

import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { useAccountEdges } from './hooks/useAccounts'
import { truncateHash } from './account.types'
import { LoadingSkeleton } from '@/shared/components/LoadingSkeleton'

interface Props {
  accountId: string
}

const EDGE_TYPE_COLORS: Record<string, string> = {
  co_timing: 'bg-red-700 text-red-200',
  co_posts_text: 'bg-orange-700 text-orange-200',
  semantic_similarity: 'bg-gray-600 text-gray-200',
  co_retweet: 'bg-blue-700 text-blue-200',
  co_hashtag: 'bg-purple-700 text-purple-200',
  co_url: 'bg-green-700 text-green-200',
}

export function AccountEdgeList({ accountId }: Props) {
  const router = useRouter()
  const { data: edges, isLoading, isError, refetch } = useAccountEdges(accountId)

  if (isLoading) {
    return (
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
        <h3 className="mb-3 text-sm font-medium text-gray-300">Connected Accounts</h3>
        <LoadingSkeleton count={5} className="h-10" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-4 text-center">
        <p className="text-sm text-red-400">Failed to load edges.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded bg-gray-700 px-3 py-1 text-sm text-gray-300 hover:bg-gray-600"
        >
          Retry
        </button>
      </div>
    )
  }

  const edgeList = edges ?? []

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
      <h3 className="mb-3 text-sm font-medium text-gray-300">Connected Accounts</h3>
      {edgeList.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500">No connections found.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Peer</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2 text-right">Weight</th>
                <th className="px-3 py-2">Window</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {edgeList.map((edge, idx) => {
                const peerId =
                  edge.source_author_id === accountId
                    ? edge.target_author_id
                    : edge.source_author_id
                const peerLabel =
                  edge.source_author_id === accountId
                    ? edge.target_pseudonym
                    : edge.source_pseudonym

                return (
                  <tr key={`${edge.edge_type}-${peerId}-${idx}`} className="hover:bg-gray-800/50">
                    <td className="px-3 py-2">
                      <button
                        onClick={() => router.push(`/accounts/${peerId}`)}
                        className="font-mono text-blue-400 hover:text-blue-300 hover:underline"
                      >
                        {truncateHash(peerLabel ?? peerId)}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={clsx(
                          'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                          EDGE_TYPE_COLORS[edge.edge_type] ?? 'bg-gray-700 text-gray-300',
                        )}
                      >
                        {edge.edge_type.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-gray-300">
                      {edge.weight.toFixed(3)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-500">
                      {edge.window_start && edge.window_end
                        ? `${new Date(edge.window_start).toLocaleDateString()} - ${new Date(edge.window_end).toLocaleDateString()}`
                        : '-'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
