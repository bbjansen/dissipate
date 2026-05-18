'use client'

import { useState } from 'react'
import type { NetworkFilterParams } from './hooks/useNetworkGraph'

const TIME_OPTIONS = [
  { label: 'Last 1h', value: 1 },
  { label: 'Last 6h', value: 6 },
  { label: 'Last 24h', value: 24 },
  { label: 'Last 7d', value: 168 },
] as const

const LIMIT_OPTIONS = [100, 250, 500, 1000] as const

interface Props {
  params: NetworkFilterParams
  onApply: (params: NetworkFilterParams) => void
  isLoading: boolean
}

export function NetworkFilters({ params, onApply, isLoading }: Props) {
  const [hours, setHours] = useState(params.hours)
  const [minWeight, setMinWeight] = useState(params.min_weight)
  const [limit, setLimit] = useState(params.limit)

  function handleApply() {
    onApply({ hours, min_weight: minWeight, limit })
  }

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-lg bg-gray-900 px-4 py-3">
      <div className="flex items-center gap-2">
        <label htmlFor="time-window" className="text-sm text-gray-400">
          Time window
        </label>
        <select
          id="time-window"
          value={hours}
          onChange={(e) => setHours(Number(e.target.value))}
          className="rounded border border-gray-700 bg-gray-800 px-2 py-1 text-sm text-gray-100 focus:border-blue-500 focus:outline-none"
        >
          {TIME_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor="min-weight" className="text-sm text-gray-400">
          Min weight
        </label>
        <input
          id="min-weight"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={minWeight}
          onChange={(e) => setMinWeight(Number(e.target.value))}
          className="h-1.5 w-24 cursor-pointer appearance-none rounded-full bg-gray-700 accent-blue-500"
        />
        <span className="w-8 text-right text-sm tabular-nums text-gray-300">
          {minWeight.toFixed(2)}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor="max-nodes" className="text-sm text-gray-400">
          Max nodes
        </label>
        <select
          id="max-nodes"
          value={limit}
          onChange={(e) => setLimit(Number(e.target.value))}
          className="rounded border border-gray-700 bg-gray-800 px-2 py-1 text-sm text-gray-100 focus:border-blue-500 focus:outline-none"
        >
          {LIMIT_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={handleApply}
        disabled={isLoading}
        className="rounded bg-blue-600 px-4 py-1 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoading ? 'Loading...' : 'Apply'}
      </button>
    </div>
  )
}
