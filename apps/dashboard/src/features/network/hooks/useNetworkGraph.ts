import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'

export interface NetworkNode {
  id: string
  platform: string
  automation_score: number
  coordination_score: number
  observation_count: number
}

export interface NetworkEdge {
  source: string
  target: string
  type: string
  weight: number
  window_start: string
  window_end: string
}

export interface NetworkGraphResponse {
  nodes: NetworkNode[]
  edges: NetworkEdge[]
}

export interface NetworkFilterParams {
  hours: number
  min_weight: number
  limit: number
}

function buildQueryString(params: NetworkFilterParams): string {
  const qs = new URLSearchParams()
  qs.set('hours', String(params.hours))
  qs.set('min_weight', String(params.min_weight))
  qs.set('limit', String(params.limit))
  return qs.toString()
}

export function useNetworkGraph(params: NetworkFilterParams) {
  return useQuery<NetworkGraphResponse>({
    queryKey: ['network', 'graph', params],
    queryFn: () =>
      apiClient<NetworkGraphResponse>(
        `/network/graph?${buildQueryString(params)}`,
      ),
    staleTime: 30_000,
  })
}
