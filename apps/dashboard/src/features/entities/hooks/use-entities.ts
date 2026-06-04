import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

// --- Types ---

export interface Entity {
  entity_id: string;
  name: string;
  entity_type: string;
  type?: string; // alias — some code still reads this
  mention_count: number;
  first_seen_at: string;
  last_seen_at: string;
}

export interface EntityListResponse {
  items: Entity[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface EntityDetail extends Entity {
  aliases: string[] | null;
  description: string | null;
  normalized: string | null;
}

export interface CoOccurrence {
  entity_id: string;
  name: string;
  entity_name?: string; // alias
  entity_type: string;
  co_occurrence_count: number;
  mention_count?: number;
  normalized?: string;
}

export interface EntityAccount {
  platform_author_id: string;
  platform: string;
  mention_count: number;
  pseudonym: string | null;
}

export interface EntityGraphNode {
  entity_id: string;
  name: string;
  entity_type: string;
  mention_count: number;
}

export interface EntityGraphEdge {
  source: string;
  target: string;
  weight: number;
}

export interface EntityGraphResponse {
  nodes: EntityGraphNode[];
  edges: EntityGraphEdge[];
}

// --- Filter params ---

export interface EntityListParams {
  page?: number;
  limit?: number;
  sort?: string;
  order?: 'asc' | 'desc';
  type?: string;
  min_mentions?: number;
  search?: string;
}

export interface EntityGraphParams {
  type?: string;
  min_mentions?: number;
  limit?: number;
}

// --- Query string builder ---

function buildEntityListQuery(params: EntityListParams): string {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.sort) qs.set('sort', params.sort);
  if (params.order) qs.set('order', params.order);
  if (params.type) qs.set('type', params.type);
  if (params.min_mentions) qs.set('min_mentions', String(params.min_mentions));
  if (params.search) qs.set('search', params.search);
  return qs.toString();
}

function buildEntityGraphQuery(params: EntityGraphParams): string {
  const qs = new URLSearchParams();
  if (params.type) qs.set('type', params.type);
  if (params.min_mentions) qs.set('min_mentions', String(params.min_mentions));
  if (params.limit) qs.set('limit', String(params.limit));
  return qs.toString();
}

// --- Hooks ---

export function useEntityList(params: EntityListParams, options?: { enabled?: boolean }) {
  return useQuery<EntityListResponse>({
    queryKey: ['entities', 'list', params],
    queryFn: () => {
      const qs = buildEntityListQuery(params);
      return apiClient<EntityListResponse>(`/entities${qs ? `?${qs}` : ''}`);
    },
    staleTime: 30_000,
    enabled: options?.enabled,
  });
}

export function useEntityDetail(id: string) {
  return useQuery<EntityDetail>({
    queryKey: ['entities', id],
    queryFn: () => apiClient<EntityDetail>(`/entities/${encodeURIComponent(id)}`),
    enabled: !!id,
    staleTime: 30_000,
  });
}

export function useEntityCoOccurrences(id: string) {
  return useQuery<CoOccurrence[]>({
    queryKey: ['entities', id, 'co-occurrences'],
    queryFn: () => apiClient<CoOccurrence[]>(`/entities/${encodeURIComponent(id)}/co-occurrences`),
    enabled: !!id,
    staleTime: 30_000,
  });
}

export function useEntityAccounts(id: string) {
  return useQuery<EntityAccount[]>({
    queryKey: ['entities', id, 'accounts'],
    queryFn: () => apiClient<EntityAccount[]>(`/entities/${encodeURIComponent(id)}/accounts`),
    enabled: !!id,
    staleTime: 30_000,
  });
}

export function useEntityGraph(params: EntityGraphParams, options?: { enabled?: boolean }) {
  return useQuery<EntityGraphResponse>({
    queryKey: ['entities', 'graph', params],
    queryFn: () => {
      const qs = buildEntityGraphQuery(params);
      return apiClient<EntityGraphResponse>(`/entities/graph${qs ? `?${qs}` : ''}`);
    },
    staleTime: 30_000,
    enabled: options?.enabled,
  });
}
