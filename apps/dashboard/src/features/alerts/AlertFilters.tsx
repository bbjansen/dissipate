'use client'

import clsx from 'clsx'

export interface FilterState {
  severities: string[]
  type: string
  dateRange: string
  page: number
}

interface AlertFiltersProps {
  filters: FilterState
  onChange: (filters: FilterState) => void
  total: number
  limit: number
}

const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const

const SEVERITY_STYLES: Record<string, { active: string; inactive: string }> = {
  critical: { active: 'bg-red-600 text-white', inactive: 'bg-gray-800 text-red-400 hover:bg-gray-700' },
  high: { active: 'bg-orange-600 text-white', inactive: 'bg-gray-800 text-orange-400 hover:bg-gray-700' },
  medium: { active: 'bg-yellow-600 text-white', inactive: 'bg-gray-800 text-yellow-400 hover:bg-gray-700' },
  low: { active: 'bg-gray-600 text-white', inactive: 'bg-gray-800 text-gray-400 hover:bg-gray-700' },
}

const TYPES = [
  { value: '', label: 'All types' },
  { value: 'score_threshold', label: 'Score threshold' },
  { value: 'new_coordination', label: 'New coordination' },
  { value: 'campaign_detected', label: 'Campaign detected' },
]

const DATE_RANGES = [
  { value: '1h', label: 'Last 1h' },
  { value: '24h', label: 'Last 24h' },
  { value: '7d', label: 'Last 7d' },
  { value: '', label: 'All' },
]

function toggleSeverity(current: string[], severity: string): string[] {
  return current.includes(severity)
    ? current.filter((s) => s !== severity)
    : [...current, severity]
}

export function AlertFilters({ filters, onChange, total, limit }: AlertFiltersProps) {
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-gray-500 mr-1">Severity:</span>
          {SEVERITIES.map((sev) => {
            const isActive = filters.severities.length === 0 || filters.severities.includes(sev)
            const styles = SEVERITY_STYLES[sev]
            return (
              <button
                key={sev}
                onClick={() => onChange({ ...filters, severities: toggleSeverity(filters.severities, sev), page: 1 })}
                className={clsx(
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  isActive ? styles.active : styles.inactive,
                )}
              >
                {sev.charAt(0).toUpperCase() + sev.slice(1)}
              </button>
            )
          })}
        </div>

        <select
          value={filters.type}
          onChange={(e) => onChange({ ...filters, type: e.target.value, page: 1 })}
          className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-1.5 text-xs text-gray-200 focus:border-blue-500 focus:outline-none"
        >
          {TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <span className="text-xs text-gray-500 mr-1">Range:</span>
          {DATE_RANGES.map((d) => (
            <button
              key={d.value}
              onClick={() => onChange({ ...filters, dateRange: d.value, page: 1 })}
              className={clsx(
                'rounded-lg px-3 py-1 text-xs font-medium transition-colors',
                filters.dateRange === d.value
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700',
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-500">
          {total} alert{total !== 1 ? 's' : ''} found
        </p>
        <div className="flex items-center gap-2">
          <button
            disabled={filters.page <= 1}
            onClick={() => onChange({ ...filters, page: filters.page - 1 })}
            className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-1 text-xs text-gray-300 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <span className="text-xs text-gray-400">
            Page {filters.page} of {totalPages}
          </span>
          <button
            disabled={filters.page >= totalPages}
            onClick={() => onChange({ ...filters, page: filters.page + 1 })}
            className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-1 text-xs text-gray-300 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  )
}
