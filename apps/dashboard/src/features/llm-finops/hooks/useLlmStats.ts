import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

export interface LlmSummary {
  total_calls: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_tokens: number;
  real_cost_usd: number;
  imputed_cost_usd: number;
  savings_usd: number;
  avg_latency_ms: number;
  cache_hits: number;
  errors: number;
  cache_hit_pct: number;
}

export interface LlmTimeseriesPoint {
  bucket: string;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  real_cost: number;
  imputed_cost: number;
  errors: number;
}

export interface LlmModelStats {
  provider: string;
  model: string;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  real_cost: number;
  imputed_cost: number;
  avg_latency_ms: number;
  errors: number;
  error_rate_pct: number;
}

export interface LlmTierStats {
  tier: string;
  calls: number;
  total_tokens: number;
  real_cost: number;
  imputed_cost: number;
}

export function useLlmSummary(period = '24h') {
  return useQuery<LlmSummary>({
    queryKey: ['stats', 'llm', 'summary', period],
    queryFn: () => apiClient<LlmSummary>(`/stats/llm/summary?period=${period}`),
    staleTime: 30_000,
  });
}

export function useLlmTimeseries(period = '24h') {
  return useQuery<LlmTimeseriesPoint[]>({
    queryKey: ['stats', 'llm', 'timeseries', period],
    queryFn: () => apiClient<LlmTimeseriesPoint[]>(`/stats/llm/timeseries?period=${period}`),
    staleTime: 30_000,
  });
}

export function useLlmByModel(period = '24h') {
  return useQuery<LlmModelStats[]>({
    queryKey: ['stats', 'llm', 'by-model', period],
    queryFn: () => apiClient<LlmModelStats[]>(`/stats/llm/by-model?period=${period}`),
    staleTime: 30_000,
  });
}

export function useLlmByTier(period = '24h') {
  return useQuery<LlmTierStats[]>({
    queryKey: ['stats', 'llm', 'by-tier', period],
    queryFn: () => apiClient<LlmTierStats[]>(`/stats/llm/by-tier?period=${period}`),
    staleTime: 30_000,
  });
}
