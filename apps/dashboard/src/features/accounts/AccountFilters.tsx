'use client'

import { PLATFORMS } from './account.types'

interface Props {
  minAutomation: number
  minCoordination: number
  platform: string
  sort: string
  onMinAutomationChange: (val: number) => void
  onMinCoordinationChange: (val: number) => void
  onPlatformChange: (val: string) => void
  onSortChange: (val: string) => void
}

const SORT_OPTIONS = [
  { value: 'coordination_score', label: 'Coordination Score' },
  { value: 'automation_score', label: 'Automation Score' },
  { value: 'observation_count', label: 'Observation Count' },
  { value: 'last_seen_at', label: 'Last Seen' },
]

export function AccountFilters({
  minAutomation,
  minCoordination,
  platform,
  sort,
  onMinAutomationChange,
  onMinCoordinationChange,
  onPlatformChange,
  onSortChange,
}: Props) {
  return (
    <div className="flex flex-wrap items-end gap-4 rounded-lg bg-gray-900 p-4">
      <div className="flex flex-col gap-1">
        <label className="text-xs text-gray-400">
          Min Automation Score: {minAutomation.toFixed(2)}
        </label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={minAutomation}
          onChange={(e) => onMinAutomationChange(parseFloat(e.target.value))}
          className="h-1.5 w-36 cursor-pointer accent-red-500"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs text-gray-400">
          Min Coordination Score: {minCoordination.toFixed(2)}
        </label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={minCoordination}
          onChange={(e) => onMinCoordinationChange(parseFloat(e.target.value))}
          className="h-1.5 w-36 cursor-pointer accent-blue-500"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs text-gray-400">Platform</label>
        <select
          aria-label="Filter by platform"
          value={platform}
          onChange={(e) => onPlatformChange(e.target.value)}
          className="rounded bg-gray-800 px-3 py-1.5 text-sm text-white"
        >
          <option value="">All platforms</option>
          {PLATFORMS.map((p) => (
            <option key={p} value={p}>
              {p.replace('_', ' ')}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs text-gray-400">Sort by</label>
        <select
          aria-label="Sort accounts"
          value={sort}
          onChange={(e) => onSortChange(e.target.value)}
          className="rounded bg-gray-800 px-3 py-1.5 text-sm text-white"
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
