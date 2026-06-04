'use client';

import { useState, useCallback } from 'react';
import { SaveViewButton } from '@/shared/components/save-view-button';
import type { NetworkFilterParams } from './hooks/use-network-graph';
import { EDGE_COLOR_MAP, EDGE_LABEL_MAP } from './network.constants';
import type { EdgeType } from './network.constants';

const TIME_PRESETS = [
  { label: '1h', value: 1 },
  { label: '6h', value: 6 },
  { label: '24h', value: 24 },
  { label: '7d', value: 168 },
  { label: '30d', value: 720 },
] as const;

const LIMIT_OPTIONS = [100, 250, 500, 1000, 2500] as const;

const EDGE_TYPES: EdgeType[] = [
  'co_timing',
  'co_posts_text',
  'co_posts_url',
  'co_posts_hashtag',
  'co_posts_media',
  'co_replies_target',
  'semantic_similarity',
  'cross_platform',
];

interface Props {
  params: NetworkFilterParams;
  onApply: (params: NetworkFilterParams) => void;
  isLoading: boolean;
  hiddenEdgeTypes?: Set<EdgeType>;
  onToggleEdgeType?: (edgeType: EdgeType) => void;
}

export function NetworkFilters({
  params,
  onApply,
  isLoading,
  hiddenEdgeTypes,
  onToggleEdgeType,
}: Props) {
  const [hours, setHours] = useState(params.hours);
  const [minWeight, setMinWeight] = useState(params.min_weight);
  const [limit, setLimit] = useState(params.limit);

  function apply(overrides: Partial<NetworkFilterParams> = {}) {
    onApply({ hours, min_weight: minWeight, limit, ...overrides });
  }

  function handlePreset(value: number) {
    setHours(value);
    apply({ hours: value });
  }

  const getSaveFilters = useCallback(() => {
    const result: Record<string, string> = {};
    if (hours !== 1) result.hours = String(hours);
    if (minWeight !== 0.5) result.min_weight = String(minWeight);
    if (limit !== 500) result.limit = String(limit);
    if (hiddenEdgeTypes && hiddenEdgeTypes.size > 0) {
      result.hidden_edges = Array.from(hiddenEdgeTypes).join(',');
    }
    return result;
  }, [hours, minWeight, limit, hiddenEdgeTypes]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-5">
        {/* Time window presets */}
        <div className="flex items-center gap-1.5">
          <span className="mr-1 text-[10px] font-medium uppercase tracking-widest text-content-muted">
            Window
          </span>
          {TIME_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => handlePreset(preset.value)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-all ${
                hours === preset.value
                  ? 'bg-cyan-500/20 text-accent ring-1 ring-cyan-500/40'
                  : 'bg-gray-800/60 text-content-secondary hover:bg-gray-700/60 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Divider */}
        <div className="h-5 w-px bg-gray-700/50" />

        {/* Weight slider */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-widest text-content-muted">
            Weight
          </span>
          <div className="relative flex items-center gap-2">
            <input
              id="min-weight"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={minWeight}
              onChange={(e) => {
                const v = Number(e.target.value);
                setMinWeight(v);
                apply({ min_weight: v });
              }}
              className="h-1 w-28 cursor-pointer appearance-none rounded-full bg-gray-700 accent-cyan-500"
            />
            <span className="min-w-[2.5rem] rounded bg-gray-800/80 px-1.5 py-0.5 text-center text-xs tabular-nums text-accent">
              {minWeight.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Divider */}
        <div className="h-5 w-px bg-gray-700/50" />

        {/* Max nodes dropdown */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-widest text-content-muted">
            Nodes
          </span>
          <select
            id="max-nodes"
            value={limit}
            onChange={(e) => {
              const v = Number(e.target.value);
              setLimit(v);
              apply({ limit: v });
            }}
            className="rounded border border-border/50 bg-gray-800/60 px-2.5 py-1 text-xs text-content transition-colors focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
          >
            {LIMIT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt.toLocaleString()}
              </option>
            ))}
          </select>
        </div>

        {/* Save View */}
        <SaveViewButton page="/network" getFilters={getSaveFilters} />

        {/* Loading indicator */}
        {isLoading && (
          <div className="ml-auto flex items-center gap-1.5">
            <svg className="h-3 w-3 animate-spin text-accent" viewBox="0 0 24 24" fill="none">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            <span className="text-[10px] text-accent">Scanning...</span>
          </div>
        )}
      </div>

      {/* Edge type filter toggles */}
      {onToggleEdgeType && (
        <div className="flex items-center gap-1.5">
          <span className="mr-1 text-[10px] font-medium uppercase tracking-widest text-content-muted">
            Edges
          </span>
          {EDGE_TYPES.map((edgeType) => {
            const isHidden = hiddenEdgeTypes?.has(edgeType) ?? false;
            const color = EDGE_COLOR_MAP[edgeType];
            return (
              <button
                key={edgeType}
                type="button"
                onClick={() => onToggleEdgeType(edgeType)}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${
                  isHidden
                    ? 'bg-gray-800/40 text-content-muted opacity-50'
                    : 'bg-gray-800/60 text-content hover:bg-gray-700/60'
                }`}
              >
                <span
                  className="inline-flex h-2 w-2 shrink-0 rounded-full transition-opacity"
                  style={{
                    backgroundColor: color,
                    opacity: isHidden ? 0.3 : 1,
                  }}
                />
                {EDGE_LABEL_MAP[edgeType]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
