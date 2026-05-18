import { create } from 'zustand'
import type { CampaignState } from '@/features/campaigns/campaign.types'

export interface CampaignFilters {
  status: CampaignState | null
  platform: string | null
  platforms: string[]
  confidence_min: number
  confidence_max: number
  coordination_score_min: number
  coordination_score_max: number
  date_from: string | null
  date_to: string | null
  coordination_types: string[]
}

export interface SortConfig {
  column: 'coordination_score' | 'last_activity_at' | 'account_count'
  direction: 'asc' | 'desc'
}

interface UiStore {
  filters: CampaignFilters
  sortConfig: SortConfig
  setFilters: (filters: Partial<CampaignFilters>) => void
  resetFilters: () => void
  setSortConfig: (config: SortConfig) => void
  liveScores: Record<string, { automation_score: number; coordination_score: number; updated_at: string }>
  upsertLiveScore: (pseudonym: string, data: { automation_score: number; coordination_score: number; updated_at: string }) => void
}

const DEFAULT_FILTERS: CampaignFilters = {
  status: null,
  platform: null,
  platforms: [],
  confidence_min: 0,
  confidence_max: 1,
  coordination_score_min: 0,
  coordination_score_max: 1,
  date_from: null,
  date_to: null,
  coordination_types: [],
}

export const useUiStore = create<UiStore>((set) => ({
  filters: { ...DEFAULT_FILTERS },
  sortConfig: { column: 'coordination_score' as const, direction: 'desc' as const },
  setFilters: (partial) => set((s) => ({ filters: { ...s.filters, ...partial } })),
  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS } }),
  setSortConfig: (config) => set({ sortConfig: config }),
  liveScores: {},
  upsertLiveScore: (pseudonym, data) =>
    set((s) => ({ liveScores: { ...s.liveScores, [pseudonym]: data } })),
}))
