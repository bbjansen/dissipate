import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'

export interface OverviewStats {
  observations: number
  accounts: number
  edges: number
  active_collectors: number
}

export interface ThroughputPoint {
  hour: string
  count: number
}

export interface ScoreBucket {
  range: string
  count: number
}

export interface SuspiciousAccount {
  id: string
  pseudonym: string
  platform: string
  coordination_score: number
  observation_count: number
}

export interface AlertItem {
  id: string
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
  title: string
  created_at: string
}

export function useOverviewStats() {
  return useQuery<OverviewStats>({
    queryKey: ['stats', 'overview'],
    queryFn: () => apiClient<OverviewStats>('/v1/stats/overview'),
    staleTime: 30_000,
  })
}

export function useThroughput() {
  return useQuery<ThroughputPoint[]>({
    queryKey: ['stats', 'throughput'],
    queryFn: () => apiClient<ThroughputPoint[]>('/v1/stats/throughput'),
    staleTime: 30_000,
  })
}

export function useScoreDistribution() {
  return useQuery<ScoreBucket[]>({
    queryKey: ['stats', 'score-distribution'],
    queryFn: () => apiClient<ScoreBucket[]>('/v1/stats/score-distribution'),
    staleTime: 30_000,
  })
}

export function useTopSuspiciousAccounts() {
  return useQuery<SuspiciousAccount[]>({
    queryKey: ['accounts', 'top-suspicious'],
    queryFn: () =>
      apiClient<SuspiciousAccount[]>(
        '/v1/accounts?sort=coordination_score&order=desc&limit=5',
      ),
    staleTime: 30_000,
  })
}

export function useRecentAlerts() {
  return useQuery<AlertItem[]>({
    queryKey: ['alerts', 'recent'],
    queryFn: () => apiClient<AlertItem[]>('/v1/alerts?limit=10'),
    staleTime: 30_000,
  })
}
