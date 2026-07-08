import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import {
  useDualSource,
  useHasServerAuth,
  type DualSourceResult,
} from '@/shared/hooks/use-local-rpc';
import {
  truncateHash,
  type Account,
  type AccountListResponse,
  type Observation,
  type Edge,
  type ScoreSnapshot,
  type AccountCampaign,
  type AccountEntity,
} from '../account.types';

// ── Local base (extension SQLite via RPC) ───────────────────────────────────

interface LocalAccountRow {
  author_id_hash: string;
  platform: string;
  first_seen_at: string;
  last_seen_at: string;
  obs_count: number;
  followers: number | null;
  following: number | null;
}

interface LocalAccountsResponse {
  items: LocalAccountRow[];
  total: number;
}

function localRowToAccount(r: LocalAccountRow): Account {
  return {
    id: r.author_id_hash,
    platform_author_id: r.author_id_hash,
    platform: r.platform,
    pseudonym: truncateHash(r.author_id_hash),
    observation_count: r.obs_count,
    first_seen_at: r.first_seen_at,
    last_seen_at: r.last_seen_at,
    followers: r.followers,
    following: r.following,
    source: 'local',
  };
}

function toLocalPage(
  local: LocalAccountsResponse | undefined,
  page: number,
  limit: number
): AccountListResponse {
  const total = local?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    items: (local?.items ?? []).map(localRowToAccount),
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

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

/**
 * The account list, extension-first. The local base is the accounts the
 * extension has observed (tier 0/1). When the user is tier-2+ AND has
 * connected an account, the server list (with threat scores, cross-user
 * coordination, and score-based filtering) supersedes the local base.
 */
export function useAccountList(
  params: AccountQueryParams = {},
  options?: { enabled?: boolean }
): DualSourceResult<AccountListResponse> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;

  return useDualSource<LocalAccountsResponse, AccountListResponse, AccountListResponse>({
    localMethod: 'getAccounts',
    localParams: { limit, offset: (page - 1) * limit, platform: params.platform },
    server: {
      queryKey: ['accounts', params],
      queryFn: () => apiClient<AccountListResponse>(`/accounts${buildAccountQueryString(params)}`),
    },
    // Server scoring/coordination is the enrichment; it wins when present,
    // otherwise the local observed accounts are the source of truth.
    merge: (local, server) =>
      server
        ? { ...server, items: server.items.map((a) => ({ ...a, source: 'enriched' as const })) }
        : toLocalPage(local, page, limit),
    enabled: options?.enabled,
  });
}

/**
 * Detail sub-resources (full threat profile, edges, score history, campaigns,
 * entities) are server enrichment — they have no local equivalent yet, so
 * they are only fetched when an account is connected. Extension-only users
 * see the panels' empty states rather than a 401. Local account-detail RPC
 * methods are a follow-up; today the list is fully local, detail enriches.
 */
export function useAccountDetail(id: string) {
  const hasAuth = useHasServerAuth();
  return useQuery<Account>({
    queryKey: ['account', id],
    queryFn: () => apiClient<Account>(`/accounts/${id}`),
    staleTime: 30_000,
    enabled: Boolean(id) && hasAuth,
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
  const hasAuth = useHasServerAuth();
  return useQuery<ObservationsListResponse>({
    queryKey: ['account', id, 'observations'],
    queryFn: () => apiClient<ObservationsListResponse>(`/accounts/${id}/observations`),
    staleTime: 30_000,
    enabled: Boolean(id) && hasAuth,
  });
}

export function useAccountEdges(id: string) {
  const hasAuth = useHasServerAuth();
  return useQuery<Edge[]>({
    queryKey: ['account', id, 'edges'],
    queryFn: () => apiClient<Edge[]>(`/accounts/${id}/edges`),
    staleTime: 30_000,
    enabled: Boolean(id) && hasAuth,
  });
}

export function useAccountScoreHistory(id: string) {
  const hasAuth = useHasServerAuth();
  return useQuery<ScoreSnapshot[]>({
    queryKey: ['account', id, 'score-history'],
    queryFn: () => apiClient<ScoreSnapshot[]>(`/accounts/${id}/score-history`),
    staleTime: 30_000,
    enabled: Boolean(id) && hasAuth,
  });
}

export function useAccountCampaigns(id: string) {
  const hasAuth = useHasServerAuth();
  return useQuery<AccountCampaign[]>({
    queryKey: ['account', id, 'campaigns'],
    queryFn: () => apiClient<AccountCampaign[]>(`/accounts/${id}/campaigns`),
    staleTime: 30_000,
    enabled: Boolean(id) && hasAuth,
  });
}

export function useAccountEntities(id: string) {
  const hasAuth = useHasServerAuth();
  return useQuery<AccountEntity[]>({
    queryKey: ['account', id, 'entities'],
    queryFn: () => apiClient<AccountEntity[]>(`/accounts/${id}/entities`),
    staleTime: 30_000,
    enabled: Boolean(id) && hasAuth,
  });
}
