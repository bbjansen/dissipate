'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { useMemo, useState } from 'react';
import { LineChart, Line, ResponsiveContainer } from 'recharts';
import { EDGE_COLOR_MAP, EDGE_LABEL_MAP } from './network.constants';
import type { EdgeType } from './network.constants';
import type { NetworkGraphResponse } from './hooks/use-network-graph';

interface TopEdge {
  id: string;
  source: string;
  target: string;
  edgeType: EdgeType;
  weight: number;
  color: string;
  label: string;
  /** Synthetic sparkline points (current weight as a single value if no history) */
  sparkline: { value: number }[];
}

interface Props {
  data: NetworkGraphResponse;
  /** Callback when the user clicks an edge row */
  onEdgeSelect?: (source: string, target: string) => void;
  /** Maximum edges to display */
  maxEdges?: number;
}

function truncateId(id: string, maxLen = 12): string {
  if (id.length <= maxLen) return id;
  return id.slice(0, maxLen - 1) + '\u2026';
}

/**
 * Generate synthetic sparkline data for an edge based on its weight.
 * When real historical data is available, this can be replaced with
 * actual time-series edge weights.
 */
function generateSparkline(weight: number, seed: number): { value: number }[] {
  const points: { value: number }[] = [];
  let s = seed;
  function nextRandom(): number {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return (s % 1000) / 1000;
  }

  // Generate 8 points showing variance around the current weight
  const variance = weight * 0.3;
  for (let i = 0; i < 8; i++) {
    const delta = (nextRandom() - 0.5) * 2 * variance;
    const val = Math.max(0, Math.min(1, weight + delta));
    points.push({ value: val });
  }
  // Last point is the current weight
  points.push({ value: weight });

  return points;
}

export function TopEdgesPanel({ data, onEdgeSelect, maxEdges = 10 }: Props) {
  const [expanded, setExpanded] = useState(false);

  const topEdges = useMemo(() => {
    if (!data || data.edges.length === 0) return [];

    // Aggregate: for duplicate source-target pairs, use max weight
    const edgeMap = new Map<string, TopEdge>();

    for (const edge of data.edges) {
      // The /network/graph edge uses source_platform_author_id/target_...; the
      // graph-DTO edge uses source/target. Coalesce to '' so string methods
      // (charCodeAt/length below) never run on undefined.
      const source: string = (edge as any).source_platform_author_id ?? edge.source ?? '';
      const target: string = (edge as any).target_platform_author_id ?? edge.target ?? '';
      const edgeType = ((edge as any).edge_type ?? edge.type) as EdgeType;
      const w = typeof edge.weight === 'string' ? parseFloat(edge.weight) : edge.weight;
      const key = `${source}:${target}:${edgeType}`;

      const existing = edgeMap.get(key);
      if (!existing || w > existing.weight) {
        edgeMap.set(key, {
          id: key,
          source,
          target,
          edgeType,
          weight: w,
          color: EDGE_COLOR_MAP[edgeType] ?? '#6b7280',
          label: EDGE_LABEL_MAP[edgeType] ?? edgeType,
          sparkline: generateSparkline(
            w,
            source.charCodeAt(0) + target.charCodeAt(0) + Math.round(w * 1000)
          ),
        });
      }
    }

    return Array.from(edgeMap.values())
      .sort((a, b) => b.weight - a.weight)
      .slice(0, maxEdges);
  }, [data, maxEdges]);

  if (topEdges.length === 0) return null;

  const maxWeight = topEdges[0]?.weight ?? 1;
  const displayEdges = expanded ? topEdges : topEdges.slice(0, 5);

  return (
    <div>
      {/* Toggle controls */}
      <div className="flex items-center justify-between px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="rounded bg-gray-800/80 px-1.5 py-0.5 text-[10px] tabular-nums text-content-muted">
            {topEdges.length}
          </span>
          {topEdges.length > 5 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="rounded px-2 py-0.5 text-[10px] text-content-muted transition-colors hover:bg-gray-800 hover:text-white"
            >
              {expanded ? 'Show less' : `Show all ${topEdges.length}`}
            </button>
          )}
        </div>
      </div>

      {/* Edge rows */}
      <div className="max-h-[360px] overflow-y-auto">
        {displayEdges.map((edge, idx) => (
          <button
            key={edge.id}
            type="button"
            onClick={() => onEdgeSelect?.(edge.source, edge.target)}
            className="flex w-full items-center gap-3 border-b border-border/30 px-4 py-2 text-left transition-colors last:border-b-0 hover:bg-white/[0.04]"
          >
            {/* Rank */}
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-gray-800/60 text-[10px] font-semibold tabular-nums text-content-secondary">
              {idx + 1}
            </span>

            {/* Source -> Target */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate font-mono text-[11px] text-accent">
                {truncateId(edge.source)}
              </span>
              <svg width="10" height="8" viewBox="0 0 12 8" className="shrink-0 text-content-muted">
                <path
                  d="M0 4h9M7 1l3 3-3 3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="truncate font-mono text-[11px] text-accent">
                {truncateId(edge.target)}
              </span>
            </div>

            {/* Edge type badge */}
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-content"
              style={{ backgroundColor: edge.color + '40', color: edge.color }}
            >
              {edge.label.split('(')[0].trim()}
            </span>

            {/* Sparkline */}
            <div className="h-[20px] w-[48px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={edge.sparkline}>
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke={edge.color}
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Weight bar */}
            <div className="flex w-[80px] shrink-0 items-center gap-1.5">
              <div className="h-[1.5px] flex-1 overflow-hidden rounded-full bg-gray-800">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${(edge.weight / maxWeight) * 100}%`,
                    backgroundColor: edge.color,
                  }}
                />
              </div>
              <span className="w-[32px] text-right text-[10px] font-semibold tabular-nums text-content">
                {edge.weight.toFixed(2)}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
