/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState } from 'react';

export interface ClusterInfo {
  id: string;
  nodeIds: Set<string>;
  nodeCount: number;
  edgeCount: number;
  avgCoordinationScore: number;
  density: number;
}

interface Props {
  nodeCount: number;
  edgeCount: number;
  avgWeight?: number;
  clusterCount?: number;
  clusters?: ClusterInfo[];
  onClusterSelect?: (nodeIds: Set<string> | null) => void;
  selectedCluster?: Set<string> | null;
}

function StatCell({
  label,
  value,
  color = 'text-content',
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-0.5 px-3 first:pl-0 last:pr-0">
      <span className={`text-xs font-semibold font-mono tabular-nums ${color}`}>{value}</span>
      <span className="text-[10px] uppercase tracking-wider text-content-muted">{label}</span>
    </div>
  );
}

function densityColor(density: number): string {
  if (density >= 0.7) return 'text-red-400';
  if (density >= 0.4) return 'text-amber-400';
  return 'text-emerald-400';
}

function coordColor(score: number): string {
  if (score >= 0.6) return 'text-red-400';
  if (score >= 0.3) return 'text-amber-400';
  return 'text-emerald-400';
}

export function NetworkStats({
  nodeCount,
  edgeCount,
  avgWeight,
  clusterCount,
  clusters,
  onClusterSelect,
  selectedCluster,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [minimized, setMinimized] = useState(false);

  const hasClusterDetails = clusters && clusters.length > 0 && onClusterSelect;

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="px-3 py-1.5 text-[11px] tabular-nums text-content-secondary hover:bg-gray-800/50 hover:text-white transition-colors flex items-center gap-2"
      >
        <span className="text-accent font-semibold">{nodeCount.toLocaleString()} N</span>
        <span className="text-content-muted">|</span>
        <span className="text-accent font-semibold">{edgeCount.toLocaleString()} E</span>
        <svg
          width="10"
          height="10"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-content-muted ml-1"
        >
          <path d="M3 7.5l3-3 3 3" />
        </svg>
      </button>
    );
  }

  return (
    <div className="px-4 py-2.5">
      {/* Summary row */}
      <div className="flex items-center divide-x divide-gray-700/40">
        <StatCell label="Nodes" value={nodeCount.toLocaleString()} color="text-accent" />
        <StatCell label="Edges" value={edgeCount.toLocaleString()} color="text-accent" />
        {avgWeight !== undefined && (
          <StatCell label="Avg Weight" value={avgWeight!.toFixed(2)} color="text-amber-400" />
        )}
        {clusterCount !== undefined && (
          <div className="flex items-center gap-1.5 px-3">
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-xs font-semibold font-mono tabular-nums text-emerald-400">
                {clusterCount!.toLocaleString()}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-content-muted">
                Clusters
              </span>
            </div>
            {hasClusterDetails && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="ml-1 rounded p-0.5 text-content-muted transition-colors hover:bg-gray-700/40 hover:text-white"
                aria-label={expanded ? 'Collapse cluster list' : 'Expand cluster list'}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
                >
                  <path d="M3 4.5l3 3 3-3" />
                </svg>
              </button>
            )}
          </div>
        )}
        {/* Minimize button */}
        <div className="pl-2 border-l border-border/40">
          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="rounded p-0.5 text-content-muted transition-colors hover:bg-gray-700/40 hover:text-white"
            aria-label="Minimize stats"
            title="Minimize"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            >
              <path d="M3 6h6" />
            </svg>
          </button>
        </div>
      </div>

      {/* Cluster detail panel */}
      {hasClusterDetails && expanded && (
        <div className="mt-2.5 border-t border-border/30 pt-2.5">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-[10px] font-semibold uppercase tracking-widest text-content-muted">
              Cluster breakdown
            </h4>
            {selectedCluster && (
              <button
                type="button"
                onClick={() => onClusterSelect(null)}
                className="flex items-center gap-1 rounded px-2 py-0.5 text-[10px] text-content-secondary transition-colors hover:bg-gray-700/40 hover:text-white"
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
                Clear
              </button>
            )}
          </div>

          <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
            {clusters.map((cluster, idx) => {
              const isSelected =
                selectedCluster !== null &&
                selectedCluster !== undefined &&
                cluster.nodeIds.size === selectedCluster.size &&
                [...cluster.nodeIds].every((n) => selectedCluster.has(n));

              return (
                <button
                  key={cluster.id}
                  type="button"
                  onClick={() => onClusterSelect(isSelected ? null : cluster.nodeIds)}
                  className={`flex w-full items-center gap-3 rounded-md px-2.5 py-1.5 text-left transition-all ${
                    isSelected
                      ? 'bg-cyan-500/15 ring-1 ring-cyan-500/30'
                      : 'bg-white/[0.02] hover:bg-white/[0.04]'
                  }`}
                >
                  {/* Cluster index */}
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-gray-700/60 text-[10px] font-semibold tabular-nums text-content">
                    {idx + 1}
                  </span>

                  {/* Stats */}
                  <div className="flex flex-1 items-center gap-3">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-content-muted">Nodes</span>
                      <span className="text-xs font-semibold tabular-nums text-content">
                        {cluster.nodeCount}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-content-muted">Coord</span>
                      <span
                        className={`text-xs font-semibold tabular-nums ${coordColor(cluster.avgCoordinationScore)}`}
                      >
                        {cluster.avgCoordinationScore.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-content-muted">Density</span>
                      <span
                        className={`text-xs font-semibold tabular-nums ${densityColor(cluster.density)}`}
                      >
                        {cluster.density.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
