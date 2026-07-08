import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

export interface OverviewStats {
  observations: number;
  accounts: number;
  edges: number;
  active_collectors: number;
  alerts_24h: number;
  open_campaigns: number;
  entities?: number;
}

export interface ThroughputPoint {
  bucket: string;
  obs_count: string | number;
}

export interface ScoreBucket {
  bucket: number;
  count: string | number;
}

export interface SuspiciousAccount {
  platform_author_id: string;
  platform: string;
  automation_score: number | null;
  coordination_score: number | null;
  observation_count: number;
}

export interface AlertItem {
  alert_id: string;
  type: string;
  severity: string;
  title: string;
  body: string | null;
  created_at: string;
  acknowledged_at: string | null;
}

export function useOverviewStats() {
  return useQuery<OverviewStats>({
    queryKey: ['stats', 'overview'],
    queryFn: () => apiClient<OverviewStats>('/stats/overview'),
    staleTime: 30_000,
  });
}

export function useThroughput() {
  return useQuery<ThroughputPoint[]>({
    queryKey: ['stats', 'throughput'],
    queryFn: () => apiClient<ThroughputPoint[]>('/stats/throughput'),
    staleTime: 30_000,
  });
}

export function useScoreDistribution() {
  return useQuery<ScoreBucket[]>({
    queryKey: ['stats', 'score-distribution'],
    queryFn: () => apiClient<ScoreBucket[]>('/stats/score-distribution'),
    staleTime: 30_000,
  });
}

export interface AccountsListResponse {
  items: SuspiciousAccount[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export function useTopSuspiciousAccounts(page = 1, limit = 15) {
  return useQuery<AccountsListResponse>({
    queryKey: ['accounts', 'top-suspicious', page, limit],
    queryFn: () =>
      apiClient<AccountsListResponse>(
        `/accounts?sort=coordination_score&order=desc&limit=${limit}&page=${page}`
      ),
    staleTime: 30_000,
  });
}

export interface CollectorHealthBucket {
  trust_tier: string;
  count: number;
  avg_trust_score: number;
}

/**
 * Shape returned by `GET /stats/activity-feed`. Field names/types mirror the
 * columns the stats repository projects (apps/api stats.repository.ts,
 * getActivityFeed) — the controller returns raw rows, so this must stay in
 * lockstep with that SELECT. Do NOT declare columns the query does not select
 * (e.g. extracted_entities / author demographics live on other endpoints).
 */
export interface ActivityFeedItem {
  observation_id: string;
  platform: string | null;
  narrative_domain: string;
  emotional_valence: string | null;
  cc_sentiment: string | null;
  manipulation_tactics: string[] | null;
  threat_actor_type: string | null;
  threat_level: string | null;
  geographic_signals: string | string[] | null;
  subculture_indicators: string[] | null;
  key_claims: string[] | null;
  llm_provider: string | null;
  llm_enriched_at: string;
}

export function useActivityFeed() {
  return useQuery<ActivityFeedItem[]>({
    queryKey: ['stats', 'activity-feed'],
    queryFn: () => apiClient<ActivityFeedItem[]>('/stats/activity-feed'),
    refetchInterval: 10_000,
    staleTime: 5_000,
  });
}

export function useCollectorHealth() {
  return useQuery<CollectorHealthBucket[]>({
    queryKey: ['stats', 'collector-health'],
    queryFn: () => apiClient<CollectorHealthBucket[]>('/stats/collector-health'),
    staleTime: 60_000,
  });
}

interface RecentAlertsResponse {
  items: AlertItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export function useRecentAlerts() {
  return useQuery<RecentAlertsResponse>({
    queryKey: ['alerts', 'recent'],
    queryFn: () => apiClient<RecentAlertsResponse>('/alerts?limit=10'),
    staleTime: 30_000,
  });
}
