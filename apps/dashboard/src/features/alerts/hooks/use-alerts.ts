import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';
import { useDualSource, type DualSourceResult } from '@/shared/hooks/use-local-rpc';

export interface SeverityCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
}

/**
 * Server-aggregated alert stats — mirrors GET /v1/alerts/stats
 * (AlertStatsResponse). Counts are computed over the FULL non-dismissed set for
 * the window, so the stat/timeline/response/geo widgets are accurate even past
 * the 100-row cap the list endpoint enforces.
 */
export interface AlertStatsResponse {
  window_hours: number;
  by_severity: SeverityCounts;
  by_severity_previous: SeverityCounts;
  timeline: Array<{ hour: string } & SeverityCounts>;
  response: {
    acknowledged_count: number;
    total_count: number;
    avg_ack_minutes: number | null;
    by_hour: Array<{ hour: string; avg_minutes: number | null; count: number }>;
  };
  by_geo: Array<{ region: string; count: number }>;
}

export function useAlertStats(hours = 24) {
  return useQuery<AlertStatsResponse>({
    queryKey: ['alerts', 'stats', hours],
    queryFn: () => apiClient<AlertStatsResponse>(`/alerts/stats?hours=${hours}`),
    staleTime: 15_000,
    retry: false,
  });
}

export interface Alert {
  alert_id: string;
  type: 'score_threshold' | 'new_coordination' | 'campaign_detected';
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  title: string;
  body: string;
  account_id: string | null;
  campaign_id: string | null;
  created_at: string;
  acknowledged_at: string | null;
  dismissed_at: string | null;
}

export interface AlertsResponse {
  items: Alert[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AlertFilters {
  page: number;
  limit: number;
  severity?: string;
  type?: string;
  since?: string;
}

function buildQueryString(params: AlertFilters): string {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page));
  qs.set('limit', String(params.limit));
  if (params.severity) qs.set('severity', params.severity);
  if (params.type) qs.set('type', params.type);
  if (params.since) qs.set('since', params.since);
  return qs.toString();
}

// ── Local base: co-action alerts from the extension's own observations ──────

interface CoActionAlert {
  text_hash: string;
  author_count: number;
  latest: string;
}

function coActionSeverity(authorCount: number): Alert['severity'] {
  if (authorCount >= 10) return 'critical';
  if (authorCount >= 5) return 'high';
  if (authorCount >= 3) return 'medium';
  return 'low';
}

function coActionToAlert(c: CoActionAlert): Alert {
  return {
    alert_id: `coaction:${c.text_hash}`,
    type: 'new_coordination',
    severity: coActionSeverity(c.author_count),
    title: `Coordinated content across ${c.author_count} accounts`,
    body: `The same content was posted by ${c.author_count} distinct accounts in the last 24h — a local co-action signal.`,
    account_id: null,
    campaign_id: null,
    created_at: c.latest,
    acknowledged_at: null,
    dismissed_at: null,
  };
}

function toLocalAlertsPage(
  items: CoActionAlert[] | undefined,
  page: number,
  limit: number
): AlertsResponse {
  const all = (items ?? []).map(coActionToAlert);
  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  return {
    items: all.slice(start, start + limit),
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

/**
 * Alerts, extension-first. The local base is the co-action signal the
 * extension computes from its own observations (same content posted by
 * multiple accounts). When the user is tier-2+ AND connected, the server's
 * richer alert stream (score thresholds, campaign detection, acknowledge/
 * dismiss state) supersedes it.
 */
export function useAlerts(
  params: AlertFilters,
  options?: { enabled?: boolean }
): DualSourceResult<AlertsResponse> {
  return useDualSource<{ items: CoActionAlert[] }, AlertsResponse, AlertsResponse>({
    localMethod: 'getCoActionAlerts',
    server: {
      queryKey: ['alerts', params],
      queryFn: () => apiClient<AlertsResponse>(`/alerts?${buildQueryString(params)}`),
    },
    merge: (local, server) =>
      server ? server : toLocalAlertsPage(local?.items, params.page, params.limit),
    enabled: options?.enabled,
  });
}

export function useAcknowledgeAlert() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (alertId: string) =>
      // Local co-action alerts are live-computed, not server-stored — ack is a
      // client-side no-op for them (the optimistic update below still applies).
      alertId.startsWith('coaction:')
        ? Promise.resolve(null as unknown as Alert)
        : apiClient<Alert>(`/alerts/${alertId}/acknowledge`, { method: 'POST' }),
    onMutate: async (alertId) => {
      await queryClient.cancelQueries({ queryKey: ['alerts'] });
      const previous = queryClient.getQueriesData<AlertsResponse>({
        queryKey: ['alerts'],
      });
      queryClient.setQueriesData<AlertsResponse>({ queryKey: ['alerts'] }, (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((a: Alert) =>
            a.alert_id === alertId ? { ...a, acknowledged_at: new Date().toISOString() } : a
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });
}

export function useDismissAlert() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (alertId: string) =>
      alertId.startsWith('coaction:')
        ? Promise.resolve(null as unknown as Alert)
        : apiClient<Alert>(`/alerts/${alertId}/dismiss`, { method: 'POST' }),
    onMutate: async (alertId) => {
      await queryClient.cancelQueries({ queryKey: ['alerts'] });
      const previous = queryClient.getQueriesData<AlertsResponse>({
        queryKey: ['alerts'],
      });
      queryClient.setQueriesData<AlertsResponse>({ queryKey: ['alerts'] }, (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.filter((a: Alert) => a.alert_id !== alertId),
        };
      });
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });
}
