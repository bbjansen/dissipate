import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { apiClient } from '@/shared/api/api.client'
import { useUiStore } from '@/store/ui.store'
import type { CampaignDto } from './campaign.types'

export function useCampaignDetail(id: string) {
  const queryClient = useQueryClient()
  const { setFilters } = useUiStore()
  const [timeWindowFilter, setTimeWindowFilter] = useState<{ from: string; to: string } | null>(null)

  const query = useQuery<CampaignDto>({
    queryKey: ['campaign', id],
    queryFn: () => apiClient<CampaignDto>(`/v1/campaigns/${id}`),
    staleTime: 30_000,
    enabled: Boolean(id),
  })

  useEffect(() => {
    if (query.data?.status === 'detected') {
      apiClient(`/v1/campaigns/${id}/open`, { method: 'POST' }).then(() => {
        queryClient.invalidateQueries({ queryKey: ['campaign', id] })
      }).catch(() => { /* ignore open failures */ })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data?.status, id])

  return { ...query, campaign: query.data ?? null, timeWindowFilter, setTimeWindowFilter }
}
