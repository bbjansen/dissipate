import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import type {
  Account,
  AccountListResponse,
  Observation,
  Edge,
  ScoreSnapshot,
  AccountCampaign,
  AccountEntity,
} from '../account.types';

export interface AccountQueryParams {
  sort?: string;
  order?: 'asc' | 'desc';
  page?: number;
  limit?: number;
  min_automation_score?: number;
  min_coordination_score?: number;
  platform?: string;
  q?: string;
}

function buildAccountQueryString(params: AccountQueryParams): string {
  const qs = new URLSearchParams();
  if (params.sort) qs.set('sort', params.sort);
  if (params.order) qs.set('order', params.order);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.min_automation_score && params.min_automation_score > 0)
    qs.set('min_score', String(params.min_automation_score));
  if (params.min_coordination_score && params.min_coordination_score > 0)
    qs.set('min_coordination_score', String(params.min_coordination_score));
  if (params.platform) qs.set('platform', params.platform);
  if (params.q) qs.set('q', params.q);
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function useAccountList(params: AccountQueryParams = {}, options?: { enabled?: boolean }) {
  return useQuery<AccountListResponse>({
    queryKey: ['accounts', params],
    queryFn: () => apiClient<AccountListResponse>(`/accounts${buildAccountQueryString(params)}`),
    staleTime: 30_000,
    ...options,
  });
}

export function useAccountDetail(id: string) {
  return useQuery<Account>({
    queryKey: ['account', id],
    queryFn: () => apiClient<Account>(`/accounts/${id}`),
    staleTime: 30_000,
    enabled: Boolean(id),
  });
}

export interface ObservationsListResponse {
  items: Observation[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export function useAccountObservations(id: string) {
  return useQuery<ObservationsListResponse>({
    queryKey: ['account', id, 'observations'],
    queryFn: () => apiClient<ObservationsListResponse>(`/accounts/${id}/observations`),
    staleTime: 30_000,
    enabled: Boolean(id),
  });
}

export function useAccountEdges(id: string) {
  return useQuery<Edge[]>({
    queryKey: ['account', id, 'edges'],
    queryFn: () => apiClient<Edge[]>(`/accounts/${id}/edges`),
    staleTime: 30_000,
    enabled: Boolean(id),
  });
}

export function useAccountScoreHistory(id: string) {
  return useQuery<ScoreSnapshot[]>({
    queryKey: ['account', id, 'score-history'],
    queryFn: () => apiClient<ScoreSnapshot[]>(`/accounts/${id}/score-history`),
    staleTime: 30_000,
    enabled: Boolean(id),
  });
}

export function useAccountCampaigns(id: string) {
  return useQuery<AccountCampaign[]>({
    queryKey: ['account', id, 'campaigns'],
    queryFn: () => apiClient<AccountCampaign[]>(`/accounts/${id}/campaigns`),
    staleTime: 30_000,
    enabled: Boolean(id),
  });
}

export function useAccountEntities(id: string) {
  return useQuery<AccountEntity[]>({
    queryKey: ['account', id, 'entities'],
    queryFn: () => apiClient<AccountEntity[]>(`/accounts/${id}/entities`),
    staleTime: 30_000,
    enabled: Boolean(id),
  });
}
