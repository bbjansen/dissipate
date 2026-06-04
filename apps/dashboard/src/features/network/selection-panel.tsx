/* eslint-disable max-lines, max-params -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/shared/stores/auth.store';
import type MultiGraph from 'graphology';
import { EDGE_LABEL_MAP } from './network.constants';
import type { EdgeType } from './network.constants';

interface Props {
  selectedNodes: Set<string>;
  graph: MultiGraph | null;
  onClearSelection: () => void;
  onFindConnections: () => void;
}

interface AggregateStats {
  count: number;
  avgAutomation: number;
  avgCoordination: number;
  totalObservations: number;
  platformDistribution: Map<string, number>;
  commonEdgeTypes: Map<string, number>;
}

function computeAggregateStats(graph: MultiGraph, selectedNodes: Set<string>): AggregateStats {
  let totalAutomation = 0;
  let totalCoordination = 0;
  let totalObservations = 0;
  const platformDistribution = new Map<string, number>();
  const edgeTypeCounts = new Map<string, number>();

  for (const nodeId of selectedNodes) {
    if (!graph.hasNode(nodeId)) continue;
    const attrs = graph.getNodeAttributes(nodeId);
    totalAutomation += (attrs.automation_score as number) ?? 0;
    totalCoordination += (attrs.coordination_score as number) ?? 0;
    totalObservations += (attrs.observation_count as number) ?? 0;
    const platform = (attrs.platform as string) ?? 'unknown';
    platformDistribution.set(platform, (platformDistribution.get(platform) ?? 0) + 1);
  }

  // Count edge types between selected nodes only
  const selectedArray = Array.from(selectedNodes);
  for (let i = 0; i < selectedArray.length; i++) {
    for (let j = i + 1; j < selectedArray.length; j++) {
      const a = selectedArray[i];
      const b = selectedArray[j];
      if (!graph.hasNode(a) || !graph.hasNode(b)) continue;
      graph.forEachEdge(a, (_edge, edgeAttrs, source, target) => {
        const other = source === a ? target : source;
        if (other === b) {
          const edgeType = (edgeAttrs.edgeType ?? edgeAttrs.type) as EdgeType;
          const label = EDGE_LABEL_MAP[edgeType] ?? edgeType;
          edgeTypeCounts.set(label, (edgeTypeCounts.get(label) ?? 0) + 1);
        }
      });
    }
  }

  const count = selectedNodes.size;
  return {
    count,
    avgAutomation: count > 0 ? totalAutomation / count : 0,
    avgCoordination: count > 0 ? totalCoordination / count : 0,
    totalObservations,
    platformDistribution,
    commonEdgeTypes: edgeTypeCounts,
  };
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
};

export function SelectionPanel({
  selectedNodes,
  graph,
  onClearSelection,
  onFindConnections,
}: Props) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const router = useRouter();

  const stats = useMemo(() => {
    if (!graph || selectedNodes.size === 0) return null;
    return computeAggregateStats(graph, selectedNodes);
  }, [graph, selectedNodes]);

  const handleViewAllAccounts = useCallback(() => {
    const ids = Array.from(selectedNodes).join(',');
    router.push(`/accounts?ids=${encodeURIComponent(ids)}`);
  }, [router, selectedNodes]);

  const handleCopyIds = useCallback(() => {
    const ids = Array.from(selectedNodes).join('\n');
    navigator.clipboard.writeText(ids);
  }, [selectedNodes]);

  if (!stats || stats.count === 0) return null;

  const platformEntries = Array.from(stats.platformDistribution.entries()).sort(
    (a, b) => b[1] - a[1]
  );
  const edgeTypeEntries = Array.from(stats.commonEdgeTypes.entries()).sort((a, b) => b[1] - a[1]);

  return (
    <div className="absolute bottom-16 left-1/2 z-30 -translate-x-1/2">
      <div className="w-[560px] rounded-xl border border-border/40 bg-gray-800 shadow-2xl shadow-black/50">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/30 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-cyan-400" />
            <span className="text-xs font-semibold text-content">
              {stats.count} Node{stats.count !== 1 ? 's' : ''} Selected
            </span>
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            className="rounded p-1 text-content-muted transition-colors hover:bg-gray-800 hover:text-white"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            >
              <path d="M3 3l8 8M11 3l-8 8" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="px-4 py-3">
          {/* Stats row */}
          <div className="mb-3 grid grid-cols-4 gap-3">
            <div className="rounded-md bg-white/[0.02] px-2.5 py-2 text-center">
              <span className="block text-[10px] text-content-muted">Avg Automation</span>
              <span className="text-xs font-bold font-mono tabular-nums text-amber-400">
                {stats.avgAutomation.toFixed(2)}
              </span>
            </div>
            <div className="rounded-md bg-white/[0.02] px-2.5 py-2 text-center">
              <span className="block text-[10px] text-content-muted">Avg Coordination</span>
              <span className="text-xs font-bold font-mono tabular-nums text-red-400">
                {stats.avgCoordination.toFixed(2)}
              </span>
            </div>
            <div className="rounded-md bg-white/[0.02] px-2.5 py-2 text-center">
              <span className="block text-[10px] text-content-muted">Observations</span>
              <span className="text-xs font-bold font-mono tabular-nums text-content">
                {stats.totalObservations.toLocaleString()}
              </span>
            </div>
            <div className="rounded-md bg-white/[0.02] px-2.5 py-2 text-center">
              <span className="block text-[10px] text-content-muted">Platforms</span>
              <span className="text-xs font-bold font-mono tabular-nums text-accent">
                {stats.platformDistribution.size}
              </span>
            </div>
          </div>

          {/* Platform distribution */}
          {platformEntries.length > 0 && (
            <div className="mb-3">
              <span className="mb-1.5 block text-[10px] font-medium uppercase tracking-widest text-content-muted">
                Platforms
              </span>
              <div className="flex flex-wrap gap-1.5">
                {platformEntries.map(([platform, count]) => (
                  <span
                    key={platform}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium text-content"
                    style={{
                      backgroundColor:
                        (PLATFORM_COLORS[platform.toLowerCase()] ?? '#6b7280') + '40',
                    }}
                  >
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: PLATFORM_COLORS[platform.toLowerCase()] ?? '#6b7280',
                      }}
                    />
                    {platform} ({count})
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Common edge types between selected */}
          {edgeTypeEntries.length > 0 && (
            <div className="mb-3">
              <span className="mb-1.5 block text-[10px] font-medium uppercase tracking-widest text-content-muted">
                Connections Between Selected
              </span>
              <div className="flex flex-wrap gap-1.5">
                {edgeTypeEntries.map(([edgeType, count]) => (
                  <span
                    key={edgeType}
                    className="inline-flex items-center gap-1 rounded bg-gray-800/60 px-2 py-0.5 text-[10px] text-content"
                  >
                    {edgeType}
                    <span className="font-bold text-accent">{count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center gap-2 border-t border-border/30 pt-3">
            <button
              type="button"
              onClick={handleViewAllAccounts}
              className="flex items-center gap-1.5 rounded-md bg-cyan-600/80 px-3 py-1.5 text-[11px] font-medium text-content transition-all hover:bg-cyan-500/80"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              View All Accounts
            </button>
            <button
              type="button"
              onClick={handleCopyIds}
              disabled={!isAuthenticated}
              title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
              className={`flex items-center gap-1.5 rounded-md border border-border/50 px-3 py-1.5 text-[11px] font-medium text-content transition-colors ${!isAuthenticated ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-800 hover:text-white'}`}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
              </svg>
              Copy IDs
            </button>
            <button
              type="button"
              onClick={onFindConnections}
              className="flex items-center gap-1.5 rounded-md border border-border/50 px-3 py-1.5 text-[11px] font-medium text-content transition-colors hover:bg-gray-800 hover:text-white"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8.5 6h7M8.5 6a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM15.5 6a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" />
                <path d="M12 18a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM8.5 6l3.5 7M15.5 6l-3.5 7" />
              </svg>
              Find Connections
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              className="ml-auto flex items-center gap-1 rounded-md border border-border/50 px-3 py-1.5 text-[11px] text-content-secondary transition-colors hover:bg-gray-800 hover:text-white"
            >
              <svg
                width="10"
                height="10"
                viewBox="0 0 10 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              >
                <path d="M2 2l6 6M8 2l-6 6" />
              </svg>
              Clear Selection
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
