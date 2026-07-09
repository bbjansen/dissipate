'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { useAccountEdges } from './hooks/use-accounts';
import { truncateHash } from './account.types';
import { AccountEmptyState } from './account-empty-state';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';

interface Props {
  accountId: string;
}

interface Neighbor {
  peerId: string;
  edgeTypes: Set<string>;
  totalWeight: number;
}

const EDGE_TYPE_DOT: Record<string, string> = {
  co_timing: 'bg-red-400',
  co_posts_text: 'bg-orange-400',
  semantic_similarity: 'bg-gray-400',
  co_retweet: 'bg-blue-400',
  co_hashtag: 'bg-purple-400',
  co_url: 'bg-green-400',
};

function weightColor(weight: number): string {
  if (weight >= 2.0) return 'text-red-400';
  if (weight >= 1.0) return 'text-amber-400';
  if (weight >= 0.5) return 'text-yellow-400';
  return 'text-content-secondary';
}

export function AccountCoordinationNetwork({ accountId }: Props) {
  const router = useRouter();
  const { data: edges, isLoading, isError, refetch } = useAccountEdges(accountId);

  const neighbors = useMemo<Neighbor[]>(() => {
    const rawEdges = edges ?? [];
    const map = new Map<string, Neighbor>();

    for (const edge of rawEdges) {
      const peerId =
        edge.source_platform_author_id === accountId
          ? edge.target_platform_author_id
          : edge.source_platform_author_id;

      const existing = map.get(peerId);
      if (existing) {
        existing.edgeTypes.add(edge.edge_type);
        existing.totalWeight += Number(edge.weight);
      } else {
        map.set(peerId, {
          peerId,
          edgeTypes: new Set([edge.edge_type]),
          totalWeight: Number(edge.weight),
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => b.totalWeight - a.totalWeight)
      .slice(0, 10);
  }, [edges, accountId]);

  if (isLoading) {
    return <LoadingSkeleton count={5} className="h-8" />;
  }

  if (isError) {
    return (
      <div className="text-center">
        <p className="text-xs text-red-400">Failed to load coordination data.</p>
        <button
          onClick={() => refetch()}
          className="mt-2 rounded-lg border border-border bg-gray-800 px-3 py-1 text-xs text-content transition-colors hover:border-gray-600 hover:bg-gray-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (neighbors.length === 0) {
    return (
      <AccountEmptyState
        feature="the coordination network"
        connectedEmptyMessage="No coordination neighbors found."
      />
    );
  }

  return (
    <div className="rounded-lg bg-white/[0.02] p-4">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
        Coordination Network
      </h3>
      <div className="space-y-1">
        {neighbors.map((neighbor) => (
          <button
            key={neighbor.peerId}
            onClick={() => router.push(`/accounts/${neighbor.peerId}`)}
            className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
          >
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-cyan-400">
              {truncateHash(neighbor.peerId)}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {Array.from(neighbor.edgeTypes).map((type) => (
                <span
                  key={type}
                  className={clsx(
                    'inline-block h-2 w-2 rounded-full',
                    EDGE_TYPE_DOT[type] ?? 'bg-gray-500'
                  )}
                  title={type.replace(/_/g, ' ')}
                />
              ))}
            </span>
            <span
              className={clsx(
                'shrink-0 font-mono tabular-nums text-xs font-semibold',
                weightColor(neighbor.totalWeight)
              )}
            >
              {neighbor.totalWeight.toFixed(2)}
            </span>
          </button>
        ))}
      </div>
      {/* Edge type legend */}
      <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-2">
        {Object.entries(EDGE_TYPE_DOT).map(([type, dotClass]) => (
          <span key={type} className="flex items-center gap-1 text-[9px] text-content-muted">
            <span className={clsx('inline-block h-1.5 w-1.5 rounded-full', dotClass)} />
            {type.replace(/_/g, ' ')}
          </span>
        ))}
      </div>
    </div>
  );
}
