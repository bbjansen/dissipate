'use client'

import { useState } from 'react'
import type { NetworkFilterParams } from './hooks/useNetworkGraph'
import { EDGE_COLOR_MAP, EDGE_LABEL_MAP } from './network.constants'
import type { EdgeType } from './network.constants'

const TIME_PRESETS = [
  { label: '1h', value: 1 },
  { label: '6h', value: 6 },
  { label: '24h', value: 24 },
  { label: '7d', value: 168 },
  { label: '30d', value: 720 },
] as const

const LIMIT_OPTIONS = [100, 250, 500, 1000, 2500] as const

const EDGE_TYPES: EdgeType[] = [
  'co_timing',
  'co_posts_text',
  'co_posts_url',
  'co_posts_hashtag',
  'co_posts_media',
  'co_replies_target',
  'semantic_similarity',
  'cross_platform',
]

interface Props {
  params: NetworkFilterParams
  onApply: (params: NetworkFilterParams) => void
  isLoading: boolean
  hiddenEdgeTypes?: Set<EdgeType>
  onToggleEdgeType?: (edgeType: EdgeType) => void
}

export function NetworkFilters({ params, onApply, isLoading, hiddenEdgeTypes, onToggleEdgeType }: Props) {
  const [hours, setHours] = useState(params.hours)
  const [minWeight, setMinWeight] = useState(params.min_weight)
  const [limit, setLimit] = useState(params.limit)

  function handleApply() {
    onApply({ hours, min_weight: minWeight, limit })
  }

  function handlePreset(value: number) {
    setHours(value)
    onApply({ hours: value, min_weight: minWeight, limit })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-5">
        {/* Time window presets */}
        <div className="flex items-center gap-1.5">
          <span className="mr-1 text-[10px] font-medium uppercase tracking-widest text-gray-500">
            Window
          </span>
          {TIME_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => handlePreset(preset.value)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-all ${
                hours === preset.value
                  ? 'bg-cyan-500/20 text-cyan-400 ring-1 ring-cyan-500/40'
                  : 'bg-gray-800/60 text-gray-400 hover:bg-gray-700/60 hover:text-gray-300'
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
          <span className="text-[10px] font-medium uppercase tracking-widest text-gray-500">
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
              onChange={(e) => setMinWeight(Number(e.target.value))}
              className="h-1 w-28 cursor-pointer appearance-none rounded-full bg-gray-700 accent-cyan-500"
            />
            <span className="min-w-[2.5rem] rounded bg-gray-800/80 px-1.5 py-0.5 text-center text-xs tabular-nums text-cyan-400">
              {minWeight.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Divider */}
        <div className="h-5 w-px bg-gray-700/50" />

        {/* Max nodes dropdown */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium uppercase tracking-widest text-gray-500">
            Nodes
          </span>
          <select
            id="max-nodes"
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="rounded border border-gray-700/50 bg-gray-800/60 px-2.5 py-1 text-xs text-gray-300 transition-colors focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
          >
            {LIMIT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt.toLocaleString()}
              </option>
            ))}
          </select>
        </div>

        {/* Apply button */}
        <button
          type="button"
          onClick={handleApply}
          disabled={isLoading}
          className="ml-auto flex items-center gap-1.5 rounded bg-cyan-600/80 px-4 py-1.5 text-xs font-medium text-white transition-all hover:bg-cyan-500/80 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isLoading && (
            <svg
              className="h-3 w-3 animate-spin"
              viewBox="0 0 24 24"
              fill="none"
            >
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
          )}
          {isLoading ? 'Scanning...' : 'Apply'}
        </button>
      </div>

      {/* Edge type filter toggles */}
      {onToggleEdgeType && (
        <div className="flex items-center gap-1.5">
          <span className="mr-1 text-[10px] font-medium uppercase tracking-widest text-gray-500">
            Edges
          </span>
          {EDGE_TYPES.map((edgeType) => {
            const isHidden = hiddenEdgeTypes?.has(edgeType) ?? false
            const color = EDGE_COLOR_MAP[edgeType]
            return (
              <button
                key={edgeType}
                type="button"
                onClick={() => onToggleEdgeType(edgeType)}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${
                  isHidden
                    ? 'bg-gray-800/40 text-gray-600 opacity-50'
                    : 'bg-gray-800/60 text-gray-300 hover:bg-gray-700/60'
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
            )
          })}
        </div>
      )}
    </div>
  )
}
