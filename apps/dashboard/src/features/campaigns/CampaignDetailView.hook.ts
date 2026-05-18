import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { apiClient } from '@/shared/api/api.client'
import type { CampaignDto } from './campaign.types'
import type { GraphDto } from '@/features/network/network.util'

interface TimelinePoint {
  timestamp: string
  observation_count: number
  coordination_score: number
}

export function useCampaignDetail(id: string) {
  const queryClient = useQueryClient()
  const [timeWindowFilter, setTimeWindowFilter] = useState<{ from: string; to: string } | null>(null)

  const query = useQuery<CampaignDto>({
    queryKey: ['campaign', id],
    queryFn: () => apiClient<CampaignDto>(`/v1/campaigns/${id}`),
    staleTime: 30_000,
    enabled: Boolean(id),
  })

  const timeline = useQuery<TimelinePoint[]>({
    queryKey: ['campaign', id, 'timeline'],
    queryFn: () => apiClient<TimelinePoint[]>(`/v1/campaigns/${id}/timeline`),
    staleTime: 60_000,
    enabled: Boolean(id),
  })

  const graph = useQuery<GraphDto>({
    queryKey: ['campaign', id, 'graph'],
    queryFn: () => apiClient<GraphDto>(`/v1/campaigns/${id}/graph`),
    staleTime: 60_000,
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

  return {
    ...query,
    campaign: query.data ?? null,
    timelineData: timeline.data ?? [],
    graphData: graph.data ?? { nodes: [], edges: [] },
    timeWindowFilter,
    setTimeWindowFilter,
  }
}
