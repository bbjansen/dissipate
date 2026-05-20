import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'

export interface OverviewStats {
  observations: number
  accounts: number
  edges: number
  active_collectors: number
  alerts_24h: number
  open_campaigns: number
  entities?: number
}

export interface ThroughputPoint {
  bucket: string
  obs_count: string | number
}

export interface ScoreBucket {
  bucket: number
  count: string | number
}

export interface SuspiciousAccount {
  platform_author_id: string
  platform: string
  automation_score: number | null
  coordination_score: number | null
  observation_count: number
}

export interface AlertItem {
  alert_id: string
  type: string
  severity: string
  title: string
  body: string | null
  created_at: string
  acknowledged_at: string | null
}

export function useOverviewStats() {
  return useQuery<OverviewStats>({
    queryKey: ['stats', 'overview'],
    queryFn: () => apiClient<OverviewStats>('/stats/overview'),
    staleTime: 30_000,
  })
}

export function useThroughput() {
  return useQuery<ThroughputPoint[]>({
    queryKey: ['stats', 'throughput'],
    queryFn: () => apiClient<ThroughputPoint[]>('/stats/throughput'),
    staleTime: 30_000,
  })
}

export function useScoreDistribution() {
  return useQuery<ScoreBucket[]>({
    queryKey: ['stats', 'score-distribution'],
    queryFn: () => apiClient<ScoreBucket[]>('/stats/score-distribution'),
    staleTime: 30_000,
  })
}

export function useTopSuspiciousAccounts(page = 1, limit = 15) {
  return useQuery<{ data: SuspiciousAccount[]; meta: { total: number; page: number; limit: number } }>({
    queryKey: ['accounts', 'top-suspicious', page, limit],
    queryFn: () => apiClient<{ data: SuspiciousAccount[]; meta: { total: number; page: number; limit: number } }>(
      `/accounts?sort=coordination_score&order=desc&limit=${limit}&page=${page}`,
    ),
    staleTime: 30_000,
  })
}

export interface CollectorHealthBucket {
  trust_tier: string
  count: number
  avg_trust_score: number
}

export interface ActivityFeedItem {
  observation_id: string
  narrative_domain: string
  narrative_topic?: string | null
  emotional_valence: string | null
  manipulation_tactics: string[] | null
  threat_actor_type: string | null
  threat_level: string | null
  geographic_signals: string | string[] | null
  subculture_indicators: string[] | null
  key_claims: string[] | null
  extracted_entities: Record<string, unknown>[] | null
  llm_provider: string | null
  llm_enriched_at: string
  author_age_range: string | null
  author_gender_signals: string | null
}

export function useActivityFeed() {
  return useQuery<ActivityFeedItem[]>({
    queryKey: ['stats', 'activity-feed'],
    queryFn: () => apiClient<ActivityFeedItem[]>('/stats/activity-feed'),
    refetchInterval: 10_000,
    staleTime: 5_000,
  })
}

export function useCollectorHealth() {
  return useQuery<CollectorHealthBucket[]>({
    queryKey: ['stats', 'collector-health'],
    queryFn: () => apiClient<CollectorHealthBucket[]>('/stats/collector-health'),
    staleTime: 60_000,
  })
}

export function useRecentAlerts() {
  return useQuery<AlertItem[]>({
    queryKey: ['alerts', 'recent'],
    queryFn: async () => {
      const res = await apiClient<{ data: AlertItem[]; meta: unknown }>(
        '/alerts?limit=10',
      )
      return res.data
    },
    staleTime: 30_000,
  })
}
