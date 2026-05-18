import { useUiStore } from '@/store/ui.store'
import type { CampaignState } from './campaign.types'

const STATES: CampaignState[] = ['candidate','detected','under_review','confirmed','disputed','retracted','archived','superseded']
const PLATFORMS = ['twitter','facebook','instagram','telegram','youtube','reddit']

export function CampaignListFilters() {
  const { filters, setFilters } = useUiStore()

  return (
    <div className="flex flex-wrap gap-3 p-4 bg-gray-900 rounded-lg">
      <select
        aria-label="Filter by status"
        value={filters.status ?? ''}
        onChange={e => setFilters({ status: (e.target.value as CampaignState) || null })}
        className="rounded bg-gray-800 px-3 py-1.5 text-sm text-white"
      >
        <option value="">All statuses</option>
        {STATES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
      </select>

      <select
        aria-label="Filter by platform"
        value={filters.platform ?? ''}
        onChange={e => setFilters({ platform: e.target.value || null })}
        className="rounded bg-gray-800 px-3 py-1.5 text-sm text-white"
      >
        <option value="">All platforms</option>
        {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
      </select>

      <button
        onClick={() => setFilters({ status: null, platform: null, confidence_min: 0, confidence_max: 1 })}
        className="rounded bg-gray-700 px-3 py-1.5 text-sm text-gray-300 hover:bg-gray-600"
      >
        Clear filters
      </button>
    </div>
  )
}
