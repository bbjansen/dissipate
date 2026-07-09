import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

export interface NetworkNode {
  id: string;
  platform: string;
  automation_score: number;
  coordination_score: number;
  observation_count: number;
}

// GET /v1/network/graph returns raw graph rows: edges are keyed by
// `source_platform_author_id`/`target_platform_author_id`/`edge_type`, and
// `weight` arrives as a Postgres numeric string. The declared type previously
// claimed `source`/`target`/`type` (the campaign graph-DTO shape), which the
// endpoint never sends — consumers only worked because they bridged with
// `as any`. These are now the canonical fields; the legacy aliases stay
// optional so those defensive fallbacks keep compiling.
export interface NetworkEdge {
  source_platform_author_id: string;
  target_platform_author_id: string;
  edge_type: string;
  weight: number | string;
  window_start: string;
  window_end: string;
  /** @deprecated graph-DTO alias; not populated by /network/graph */
  source?: string;
  /** @deprecated graph-DTO alias; not populated by /network/graph */
  target?: string;
  /** @deprecated graph-DTO alias; not populated by /network/graph */
  type?: string;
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
