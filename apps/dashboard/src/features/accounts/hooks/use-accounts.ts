import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import {
  useDualSource,
  useHasServerAuth,
  type DualSourceResult,
} from '@/shared/hooks/use-local-rpc';
import {
  type Account,
  type AccountListResponse,
  type Observation,
  type Edge,
  type ScoreSnapshot,
  type AccountCampaign,
  type AccountEntity,
} from '../account.types';
import {
  localObsToObservation,
  localRowToAccount,
  type LocalAccountRow,
  type LocalAccountsResponse,
  type LocalObservationRow,
} from './account-local';

// ── Local base (extension SQLite via RPC) ───────────────────────────────────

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
 * Account detail, extension-first. The local base is the account's own row
 * from the extension (getAccount). Server enrichment (threat scores) supersedes
 * when tier-2+ and connected. The heavier sub-resources below (edges, score
 * history, campaigns, entities) have no local equivalent and stay gated on
 * connection — extension-only users see their empty states, not a 401.
 */
export function useAccountDetail(id: string): DualSourceResult<Account | undefined> {
  return useDualSource<LocalAccountRow | null, Account, Account | undefined>({
    localMethod: 'getAccount',
    localParams: { id },
    server: {
      queryKey: ['account', id],
      queryFn: () => apiClient<Account>(`/accounts/${id}`),
    },
    merge: (local, server) =>
      server
        ? { ...server, source: 'enriched' as const }
        : local
          ? localRowToAccount(local)
          : undefined,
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

/**
 * The account's observation timeline. Local base is the extension's own
 * observations of this author (getAccountObservations); server enrichment
 * (narrative domain/topic, manipulation tactics, demographics) supersedes when
 * tier-2+ and connected.
 */
export function useAccountObservations(id: string): DualSourceResult<ObservationsListResponse> {
  return useDualSource<
    { items: LocalObservationRow[]; total: number },
    ObservationsListResponse,
    ObservationsListResponse
  >({
    localMethod: 'getAccountObservations',
    localParams: { id, limit: 50, offset: 0 },
    server: {
      queryKey: ['account', id, 'observations'],
      queryFn: () => apiClient<ObservationsListResponse>(`/accounts/${id}/observations`),
    },
    merge: (local, server) => {
      if (server) return server;
      const items = (local?.items ?? []).map(localObsToObservation);
      return {
        items,
        total: local?.total ?? items.length,
        page: 1,
        limit: 50,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      };
    },
    enabled: Boolean(id),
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

export type ThreatBand = 'critical' | 'high' | 'moderate' | 'low';

/** Mirrors the API's AccountThreat (GET /v1/accounts/:id/threat). */
export interface AccountThreat {
  platform_author_id: string;
  threat_score: number;
  band: ThreatBand;
  components: {
    automation: number;
    coordination: number;
    llm_threat: number;
    campaign: number;
  };
  freshness: number;
  reasons: Array<{ code: string; label: string; weight: number }>;
  scored: boolean;
}

/**
 * The unified, backend-derived threat score for an account — one auditable
 * number + band + explainable reasons, replacing the client-side
 * max(automation, coordination) heuristics. It is a @Public() endpoint, so no
 * server-auth gate.
 */
export function useAccountThreat(id: string) {
  return useQuery<AccountThreat>({
    queryKey: ['account', id, 'threat'],
    queryFn: () => apiClient<AccountThreat>(`/accounts/${id}/threat`),
    staleTime: 30_000,
    retry: false,
    enabled: Boolean(id),
  });
}
