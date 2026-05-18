import { create } from 'zustand'
import type { CampaignState } from '@/features/campaigns/campaign.types'

export interface CampaignFilters {
  status: CampaignState | null
  platform: string | null
  confidence_min: number
  confidence_max: number
}

export interface SortConfig {
  column: 'coordination_score' | 'last_activity_at' | 'account_count'
  direction: 'asc' | 'desc'
}

interface UiStore {
  filters: CampaignFilters
  sortConfig: SortConfig
  setFilters: (filters: Partial<CampaignFilters>) => void
  setSortConfig: (config: SortConfig) => void
  liveScores: Record<string, { automation_score: number; coordination_score: number; updated_at: string }>
  upsertLiveScore: (pseudonym: string, data: { automation_score: number; coordination_score: number; updated_at: string }) => void
}

export const useUiStore = create<UiStore>((set) => ({
  filters: { status: null, platform: null, confidence_min: 0, confidence_max: 1 },
  sortConfig: { column: 'coordination_score' as const, direction: 'desc' as const },
  setFilters: (partial) => set((s) => ({ filters: { ...s.filters, ...partial } })),
  setSortConfig: (config) => set({ sortConfig: config }),
  liveScores: {},
  upsertLiveScore: (pseudonym, data) =>
    set((s) => ({ liveScores: { ...s.liveScores, [pseudonym]: data } })),
}))
