'use client'

import { useUiStore } from '@/store/ui.store'
import type { CampaignState } from './campaign.types'

const STATES: CampaignState[] = [
  'candidate', 'detected', 'under_review', 'confirmed',
  'disputed', 'retracted', 'archived', 'superseded',
]

const STATE_CHIP_STYLES: Record<CampaignState, string> = {
  candidate:    'border-slate-500 text-slate-400 hover:bg-slate-500/20',
  detected:     'border-blue-500 text-blue-400 hover:bg-blue-500/20',
  under_review: 'border-amber-500 text-amber-400 hover:bg-amber-500/20',
  confirmed:    'border-green-500 text-green-400 hover:bg-green-500/20',
  disputed:     'border-orange-500 text-orange-400 hover:bg-orange-500/20',
  retracted:    'border-red-500 text-red-400 hover:bg-red-500/20',
  archived:     'border-gray-600 text-gray-500 hover:bg-gray-600/20',
  superseded:   'border-violet-500 text-violet-400 hover:bg-violet-500/20',
}

const STATE_CHIP_ACTIVE: Record<CampaignState, string> = {
  candidate:    'bg-slate-500/30 border-slate-400 text-slate-200',
  detected:     'bg-blue-500/30 border-blue-400 text-blue-200',
  under_review: 'bg-amber-500/30 border-amber-400 text-amber-200',
  confirmed:    'bg-green-500/30 border-green-400 text-green-200',
  disputed:     'bg-orange-500/30 border-orange-400 text-orange-200',
  retracted:    'bg-red-500/30 border-red-400 text-red-200',
  archived:     'bg-gray-600/30 border-gray-500 text-gray-300',
  superseded:   'bg-violet-500/30 border-violet-400 text-violet-200',
}

const PLATFORMS = ['twitter', 'facebook', 'instagram', 'telegram', 'youtube', 'reddit']

function formatStateLabel(state: CampaignState): string {
  return state.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

export function CampaignListFilters() {
  const { filters, setFilters } = useUiStore()

  const confidencePct = Math.round((filters.confidence_min ?? 0) * 100)
  const hasActiveFilters = filters.status !== null
    || filters.platform !== null
    || filters.confidence_min > 0
    || filters.confidence_max < 1

  return (
    <div className="space-y-3 rounded-lg border border-gray-800 bg-gray-900/60 p-4">
      {/* Status chips */}
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">
          Status
        </p>
        <div className="flex flex-wrap gap-1.5">
          {STATES.map(state => {
            const isActive = filters.status === state
            return (
              <button
                key={state}
                aria-label={`Filter by ${formatStateLabel(state)}`}
                aria-pressed={isActive}
                onClick={() => setFilters({ status: isActive ? null : state })}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                  isActive
                    ? STATE_CHIP_ACTIVE[state]
                    : STATE_CHIP_STYLES[state]
                }`}
              >
                {formatStateLabel(state)}
              </button>
            )
          })}
        </div>
      </div>

      {/* Platform and confidence row */}
      <div className="flex flex-wrap items-end gap-4">
        {/* Platform dropdown */}
        <div className="min-w-[160px]">
          <label
            htmlFor="platform-filter"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gray-500"
          >
            Platform
          </label>
          <div className="relative">
            <select
              id="platform-filter"
              aria-label="Filter by platform"
              value={filters.platform ?? ''}
              onChange={e => setFilters({ platform: e.target.value || null })}
              className="w-full appearance-none rounded-md border border-gray-700 bg-gray-800 px-3 py-1.5 pr-8 text-sm text-white transition-colors hover:border-gray-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
            >
              <option value="">All platforms</option>
              {PLATFORMS.map(p => (
                <option key={p} value={p}>
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </option>
              ))}
            </select>
            <svg
              className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>

        {/* Confidence slider */}
        <div className="min-w-[200px] flex-1 max-w-xs">
          <label
            htmlFor="confidence-slider"
            className="mb-1.5 flex items-center justify-between text-xs font-medium uppercase tracking-wider text-gray-500"
          >
            <span>Min confidence</span>
            <span className="font-mono text-cyan-400">{confidencePct}%</span>
          </label>
          <input
            id="confidence-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={confidencePct}
            onChange={e => setFilters({ confidence_min: Number(e.target.value) / 100 })}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-gray-700 accent-cyan-500 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:shadow-[0_0_6px_rgba(6,182,212,0.5)]"
          />
        </div>

        {/* Clear filters */}
        {hasActiveFilters && (
          <button
            onClick={() => setFilters({ status: null, platform: null, confidence_min: 0, confidence_max: 1 })}
            className="flex items-center gap-1.5 rounded-md border border-gray-700 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-gray-600 hover:text-white"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
            Clear filters
          </button>
        )}
      </div>
    </div>
  )
}
