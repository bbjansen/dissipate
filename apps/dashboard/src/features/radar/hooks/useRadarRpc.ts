import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

const RADAR_BASE = '/v1/radar';

interface WatchlistItem {
  id: string;
  item_type: string;
  item_value: string;
  label: string | null;
  enabled: boolean;
  min_severity: string;
  track_sentiment: boolean;
  volume_threshold: number;
  created_at: string;
  updated_at: string;
}

interface RadarEvent {
  id: string;
  watchlist_item_id: string | null;
  alert_type: string;
  severity: string;
  title: string;
  body: string;
  detection_data: Record<string, unknown>;
  channel: string | null;
  delivered_at: string | null;
  created_at: string;
}

interface RadarEventStats {
  total: number;
  by_type: Record<string, number>;
  by_watchlist_item: Record<string, number>;
}

interface RadarTrendDataPoint {
  timestamp: string;
  volume: number;
  sentiment: number | null;
}

export function useRadarWatchlists() {
  return useQuery<WatchlistItem[]>({
    queryKey: ['radar', 'watchlists'],
    queryFn: () => apiClient<WatchlistItem[]>(`${RADAR_BASE}/watchlists`),
    staleTime: 30_000,
    retry: false,
  });
}

export function useCreateWatchlistItem() {
  const queryClient = useQueryClient();

  return useMutation<WatchlistItem, Error, {
    item_type: string;
    item_value: string;
    label?: string;
    track_sentiment?: boolean;
    volume_threshold?: number;
    min_severity?: string;
  }>({
    mutationFn: (params) =>
      apiClient<WatchlistItem>(`${RADAR_BASE}/watchlists`, {
        method: 'POST',
        body: params,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['radar', 'watchlists'] });
      queryClient.invalidateQueries({ queryKey: ['radar', 'events', 'stats'] });
    },
  });
}

export function useUpdateWatchlistItem() {
  const queryClient = useQueryClient();

  return useMutation<WatchlistItem, Error, {
    id: string;
    label?: string;
    enabled?: boolean;
    track_sentiment?: boolean;
    volume_threshold?: number;
    min_severity?: string;
  }>({
    mutationFn: ({ id, ...params }) =>
      apiClient<WatchlistItem>(`${RADAR_BASE}/watchlists/${id}`, {
        method: 'PUT',
        body: params,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['radar', 'watchlists'] });
    },
  });
}

export function useDeleteWatchlistItem() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (id) =>
      apiClient<void>(`${RADAR_BASE}/watchlists/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['radar', 'watchlists'] });
      queryClient.invalidateQueries({ queryKey: ['radar', 'events', 'stats'] });
    },
  });
}

export function useRadarEvents(limit?: number) {
  return useQuery<RadarEvent[]>({
    queryKey: ['radar', 'events', { limit }],
    queryFn: () =>
      apiClient<RadarEvent[]>(
        `${RADAR_BASE}/events${limit ? `?limit=${limit}` : ''}`,
      ),
    staleTime: 15_000,
    retry: false,
  });
}

export function useRadarEventStats() {
  return useQuery<RadarEventStats>({
    queryKey: ['radar', 'events', 'stats'],
    queryFn: () => apiClient<RadarEventStats>(`${RADAR_BASE}/events/stats`),
    staleTime: 15_000,
    retry: false,
  });
}

export function useRadarTrends(itemId: string | null, hours?: number) {
  return useQuery<RadarTrendDataPoint[]>({
    queryKey: ['radar', 'trends', itemId, hours],
    queryFn: () =>
      apiClient<RadarTrendDataPoint[]>(
        `${RADAR_BASE}/trends/${itemId}${hours ? `?hours=${hours}` : ''}`,
      ),
    staleTime: 60_000,
    retry: false,
    enabled: !!itemId,
  });
}

// -- Scan & Network hooks ---------------------------------------------------

export interface ScanStatusResponse {
  status: 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';
  requested_at: string | null;
  completed_at: string | null;
  accounts_discovered: number | null;
  flagged_accounts: number | null;
}

export interface NetworkSummaryResponse {
  user_id: string;
  followers_count: number;
  following_count: number;
  flagged_count: number;
  last_synced_at: string | null;
  sync_status: 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';
  total_network_size: number | null;
  total_followers: number | null;
  total_following: number | null;
  scanned_count: number;
  scanned_followers: number;
  scanned_following: number;
  scan_coverage_pct: number | null;
}

export interface FlaggedAccount {
  handle: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  automation_score: number;
  coordination_score: number;
  campaign_ids: string[];
  flagged_at: string;
  reason_summary: string;
}

export interface ThreatsEnvelope {
  accounts: FlaggedAccount[];
}

export interface ScanReportEntry {
  scan_id: string;
  started_at: string;
  completed_at: string | null;
  accounts_scanned: number;
  threats_found: number;
  duration_ms: number;
}

export function useRadarScanStatus() {
  return useQuery<ScanStatusResponse>({
    queryKey: ['radar', 'scan-status'],
    queryFn: () => apiClient<ScanStatusResponse>(`${RADAR_BASE}/scan/status`),
    staleTime: 10_000,
    retry: false,
  });
}

export function useRadarNetwork() {
  return useQuery<NetworkSummaryResponse>({
    queryKey: ['radar', 'network'],
    queryFn: () => apiClient<NetworkSummaryResponse>(`${RADAR_BASE}/network`),
    staleTime: 30_000,
    retry: false,
  });
}

export function useRadarThreats() {
  return useQuery<ThreatsEnvelope>({
    queryKey: ['radar', 'threats'],
    queryFn: () => apiClient<ThreatsEnvelope>(`${RADAR_BASE}/threats`),
    staleTime: 30_000,
    retry: false,
  });
}

export function useRadarGlobalThreats() {
  return useQuery<ThreatsEnvelope>({
    queryKey: ['radar', 'threats-global'],
    queryFn: () => apiClient<ThreatsEnvelope>(`${RADAR_BASE}/threats/global`),
    staleTime: 30_000,
  });
}

export function useRadarScanReport() {
  return useQuery<ScanReportEntry[]>({
    queryKey: ['radar', 'scan-report'],
    queryFn: () => apiClient<ScanReportEntry[]>(`${RADAR_BASE}/scan/report`),
    staleTime: 60_000,
    retry: false,
  });
}

export function useRequestRadarScan() {
  const queryClient = useQueryClient();

  return useMutation<{ message: string }, Error, string | undefined>({
    mutationFn: (handle?: string) =>
      apiClient<{ message: string }>(`${RADAR_BASE}/scan`, {
        method: 'POST',
        body: { handle },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['radar', 'scan-status'] });
      queryClient.invalidateQueries({ queryKey: ['radar', 'network'] });
    },
  });
}

export type { WatchlistItem, RadarEvent, RadarEventStats, RadarTrendDataPoint };
