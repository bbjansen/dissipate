import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'
import { useUiStore } from '@/store/ui.store'
import type { CampaignListItemDto } from './campaign.types'

export function useCampaignList() {
  const { filters, sortConfig, setFilters, setSortConfig } = useUiStore()

  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  // Send first platform via API query param for backward compat
  if (filters.platform) params.set('platform', filters.platform)
  if (filters.confidence_min > 0) params.set('confidence_min', String(filters.confidence_min))
  if (filters.confidence_max < 1) params.set('confidence_max', String(filters.confidence_max))
  const qs = params.toString()

  const query = useQuery<CampaignListItemDto[]>({
    queryKey: ['campaigns', filters],
    queryFn: async () => {
      const res = await apiClient<{ items: CampaignListItemDto[] }>(`/v1/campaigns${qs ? `?${qs}` : ''}`)
      return res.items
    },
    staleTime: 30_000,
  })

  // Apply client-side advanced filters that the API may not support
  const filtered = (query.data ?? []).filter(campaign => {
    // Multi-platform filter
    if (filters.platforms.length > 0) {
      const hasMatchingPlatform = campaign.platforms.some(p =>
        filters.platforms.includes(p),
      )
      if (!hasMatchingPlatform) return false
    }

    // Coordination score range
    if (campaign.coordination_score < filters.coordination_score_min) return false
    if (campaign.coordination_score > filters.coordination_score_max) return false

    // Date range filter
    if (filters.date_from) {
      const from = new Date(filters.date_from).getTime()
      const campaignEnd = new Date(campaign.last_activity_at).getTime()
      if (campaignEnd < from) return false
    }
    if (filters.date_to) {
      const to = new Date(filters.date_to).getTime() + 86400000 // include the "to" day
      const campaignStart = new Date(campaign.first_activity_at).getTime()
      if (campaignStart > to) return false
    }

    // Coordination type filter
    if (filters.coordination_types.length > 0) {
      const hasMatchingType = campaign.coordination_types?.some(t =>
        filters.coordination_types.includes(t),
      )
      if (!hasMatchingType) return false
    }

    return true
  })

  const sorted = [...filtered].sort((a, b) => {
    const dir = sortConfig.direction === 'asc' ? 1 : -1
    const col = sortConfig.column
    return (a[col] > b[col] ? 1 : -1) * dir
  })

  return { ...query, campaigns: sorted, filters, setFilters, sortConfig, setSortConfig }
}
