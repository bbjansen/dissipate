import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import {
  useDualSource,
  useHasServerAuth,
  type DualSourceResult,
} from '@/shared/hooks/use-local-rpc';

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

// ── Local base: the user's own Shield filter actions ────────────────────────

interface LocalAuditRow {
  id: number;
  post_id_hash: string;
  rule_id: string;
  rule_type: string;
  action: string;
  matched_value: string;
  created_at: string;
}

function localAuditToEntry(r: LocalAuditRow): AuditEntry {
  return {
    id: `local:${r.id}`,
    actor_id: null,
    actor_email: null,
    actor_role: 'you',
    action: `shield.${r.action}`,
    resource_type: 'post',
    resource_id: r.post_id_hash,
    details: { rule_id: r.rule_id, rule_type: r.rule_type, matched_value: r.matched_value },
    ip_address: null,
    created_at: r.created_at,
  };
}

function toLocalAuditPage(
  local: { items: LocalAuditRow[]; total: number } | undefined,
  page: number,
  limit: number
): AuditLogResponse {
  const total = local?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    items: (local?.items ?? []).map(localAuditToEntry),
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

/**
 * The Audit surface, extension-first. The local base is the user's OWN Shield
 * filter actions (each hide/flag the extension performed, from the local
 * `filter_audit` table). The server `/audit` compliance log (staff actors,
 * roles, IP addresses) is a distinct tier-2+ enrichment that supersedes it
 * when the user is connected on a high enough tier.
 */
export function useAuditLog(params: AuditLogFilters): DualSourceResult<AuditLogResponse> {
  return useDualSource<{ items: LocalAuditRow[]; total: number }, AuditLogResponse, AuditLogResponse>(
    {
      localMethod: 'getAuditEvents',
      localParams: { limit: params.limit, offset: (params.page - 1) * params.limit },
      server: {
        queryKey: ['audit', params],
        queryFn: () => apiClient<AuditLogResponse>(`/audit?${buildQueryString(params)}`),
      },
      merge: (local, server) => server ?? toLocalAuditPage(local, params.page, params.limit),
    }
  );
}

export function useAuditLogByResource(type: string, id: string) {
  const hasAuth = useHasServerAuth();
  return useQuery<AuditEntry[]>({
    queryKey: ['audit', 'resource', type, id],
    queryFn: () => apiClient<AuditEntry[]>(`/audit/resource/${type}/${id}`),
    enabled: !!type && !!id && hasAuth,
    staleTime: 15_000,
  });
}
