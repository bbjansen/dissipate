/* eslint-disable react-hooks/exhaustive-deps, react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { useAccountEdges } from './hooks/use-accounts';
import { truncateHash } from './account.types';
import { AccountEmptyState } from './account-empty-state';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';

const EDGES_PER_PAGE = 10;

interface Props {
  accountId: string;
}

const EDGE_TYPE_CONFIG: Record<string, { bg: string; text: string }> = {
  co_timing: { bg: 'bg-red-900/40', text: 'text-red-300' },
  co_posts_text: { bg: 'bg-orange-900/40', text: 'text-orange-300' },
  semantic_similarity: { bg: 'bg-gray-700/40', text: 'text-content' },
  co_retweet: { bg: 'bg-blue-900/40', text: 'text-blue-300' },
  co_hashtag: { bg: 'bg-purple-900/40', text: 'text-purple-300' },
  co_url: { bg: 'bg-green-900/40', text: 'text-green-300' },
};

function weightColor(weight: number): string {
  if (weight >= 0.8) return 'text-red-400';
  if (weight >= 0.5) return 'text-amber-400';
  if (weight >= 0.3) return 'text-yellow-400';
  return 'text-content-secondary';
}

function weightBarColor(weight: number): string {
  if (weight >= 0.8) return 'bg-red-500';
  if (weight >= 0.5) return 'bg-amber-500';
  if (weight >= 0.3) return 'bg-yellow-500';
  return 'bg-gray-600';
}

export function AccountEdgeList({ accountId }: Props) {
  const router = useRouter();
  const { data: edges, isLoading, isError, refetch } = useAccountEdges(accountId);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [accountId]);

  const rawEdgeList = edges ?? [];
  const edgeList = useMemo(() => {
    return rawEdgeList.filter((edge, idx, arr) => {
      const key = [edge.source_platform_author_id, edge.target_platform_author_id, edge.edge_type]
        .sort()
        .join('|');
      return (
        idx ===
        arr.findIndex((e) => {
          const k = [e.source_platform_author_id, e.target_platform_author_id, e.edge_type]
            .sort()
            .join('|');
          return k === key;
        })
      );
    });
  }, [rawEdgeList]);
  const totalPages = Math.max(1, Math.ceil(edgeList.length / EDGES_PER_PAGE));
  const pagedEdges = edgeList.slice((page - 1) * EDGES_PER_PAGE, page * EDGES_PER_PAGE);

  if (isLoading) {
    return <LoadingSkeleton count={4} className="h-10" />;
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load edges.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {edgeList.length === 0 ? (
        <AccountEmptyState
          feature="coordination edges"
          connectedEmptyMessage="No connections found."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg bg-white/[0.02]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-gray-800/30 text-[10px] uppercase tracking-wider text-content-muted">
              <tr>
                <th className="px-3 py-2">Peer Account</th>
                <th className="px-3 py-2">Edge Type</th>
                <th className="px-3 py-2">Weight</th>
                <th className="px-3 py-2 text-right">Window</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/40">
              {pagedEdges.map((edge, idx) => {
                const peerId =
                  edge.source_platform_author_id === accountId
                    ? edge.target_platform_author_id
                    : edge.source_platform_author_id;
                const peerLabel = peerId;
                const edgeConfig = EDGE_TYPE_CONFIG[edge.edge_type] ?? {
                  bg: 'bg-gray-700/40',
                  text: 'text-content',
                };

                return (
                  <tr
                    key={`${edge.edge_type}-${peerId}-${idx}`}
                    className="transition-colors hover:bg-white/[0.04]"
                  >
                    <td className="px-3 py-2.5">
                      <button
                        onClick={() => router.push(`/accounts/${peerId}`)}
                        className="font-mono text-xs text-accent transition-colors hover:text-cyan-300 hover:underline"
                      >
                        {truncateHash(peerLabel ?? peerId)}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={clsx(
                          'inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium',
                          edgeConfig.bg,
                          edgeConfig.text
                        )}
                      >
                        {edge.edge_type.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-12 overflow-hidden rounded-full bg-gray-800"
                          style={{ height: '1.5px' }}
                        >
                          <div
                            className={clsx(
                              'h-full rounded-full',
                              weightBarColor(Number(edge.weight))
                            )}
                            style={{ width: `${Math.min(Number(edge.weight) * 100, 100)}%` }}
                          />
                        </div>
                        <span
                          className={clsx(
                            'font-mono tabular-nums text-xs font-semibold',
                            weightColor(Number(edge.weight))
                          )}
                        >
                          {Number(edge.weight).toFixed(3)}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-[10px] text-content-muted">
                      {edge.window_start && edge.window_end
                        ? `${new Date(edge.window_start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} \u2013 ${new Date(edge.window_end).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                        : '\u2014'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border/40 px-2 pt-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="rounded border border-border px-2.5 py-1 text-[10px] text-content-secondary hover:bg-gray-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
              >
                Prev
              </button>
              <span className="text-[10px] text-content-muted">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="rounded border border-border px-2.5 py-1 text-[10px] text-content-secondary hover:bg-gray-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
