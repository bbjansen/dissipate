import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'
import { useUiStore } from '@/store/ui.store'
import type { CampaignListItemDto } from './campaign.types'

export function useCampaignList() {
  const { filters, sortConfig, setFilters, setSortConfig } = useUiStore()

  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  if (filters.platform) params.set('platform', filters.platform)
  if (filters.confidence_min > 0) params.set('confidence_min', String(filters.confidence_min))
  if (filters.confidence_max < 1) params.set('confidence_max', String(filters.confidence_max))
  const qs = params.toString()

  const query = useQuery<CampaignListItemDto[]>({
    queryKey: ['campaigns', filters],
    queryFn: async () => {
      const res = await apiClient<{ data: CampaignListItemDto[]; meta: unknown }>(`/v1/campaigns${qs ? `?${qs}` : ''}`)
      return res.data
    },
    staleTime: 30_000,
  })

  const sorted = [...(query.data ?? [])].sort((a, b) => {
    const dir = sortConfig.direction === 'asc' ? 1 : -1
    const col = sortConfig.column
    return (a[col] > b[col] ? 1 : -1) * dir
  })

  return { ...query, campaigns: sorted, filters, setFilters, sortConfig, setSortConfig }
}
