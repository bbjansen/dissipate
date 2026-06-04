import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

export interface NetworkNode {
  id: string;
  platform: string;
  automation_score: number;
  coordination_score: number;
  observation_count: number;
}

export interface NetworkEdge {
  source: string;
  target: string;
  type: string;
  weight: number;
  window_start: string;
  window_end: string;
}

export interface NetworkGraphResponse {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
}

export interface NetworkFilterParams {
  hours: number;
  min_weight: number;
  limit: number;
  from_date?: string;
  to_date?: string;
}

function buildQueryString(params: NetworkFilterParams): string {
  const qs = new URLSearchParams();
  qs.set('hours', String(params.hours));
  qs.set('min_weight', String(params.min_weight));
  qs.set('limit', String(params.limit));
  if (params.from_date) qs.set('from_date', params.from_date);
  if (params.to_date) qs.set('to_date', params.to_date);
  return qs.toString();
}

export function useNetworkGraph(params: NetworkFilterParams) {
  return useQuery<NetworkGraphResponse>({
    queryKey: ['network', 'graph', params],
    queryFn: () => apiClient<NetworkGraphResponse>(`/network/graph?${buildQueryString(params)}`),
    staleTime: 30_000,
  });
}
