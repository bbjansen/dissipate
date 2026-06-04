import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

export interface AuditEntry {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface AuditLogResponse {
  items: AuditEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AuditLogFilters {
  page: number;
  limit: number;
  action?: string;
  resource_type?: string;
  actor_id?: string;
  from?: string;
  to?: string;
}

function buildQueryString(params: AuditLogFilters): string {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page));
  qs.set('limit', String(params.limit));
  if (params.action) qs.set('action', params.action);
  if (params.resource_type) qs.set('resource_type', params.resource_type);
  if (params.actor_id) qs.set('actor_id', params.actor_id);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  return qs.toString();
}

export function useAuditLog(params: AuditLogFilters) {
  return useQuery<AuditLogResponse>({
    queryKey: ['audit', params],
    queryFn: () => apiClient<AuditLogResponse>(`/audit?${buildQueryString(params)}`),
    staleTime: 15_000,
  });
}

export function useAuditLogByResource(type: string, id: string) {
  return useQuery<AuditEntry[]>({
    queryKey: ['audit', 'resource', type, id],
    queryFn: () => apiClient<AuditEntry[]>(`/audit/resource/${type}/${id}`),
    enabled: !!type && !!id,
    staleTime: 15_000,
  });
}
