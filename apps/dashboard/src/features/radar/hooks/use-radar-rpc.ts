/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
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

/**
 * The events endpoint is cursor-paginated on the server
 * (`CursorPaginatedResponse<RadarEventResponse>`): the rows live under `data`,
 * not at the top level. Typing the consumer to the real envelope keeps the
 * panel from calling `.map` on the wrapper object.
 */
interface CursorPaginated<T> {
  data: T[];
  meta: { nextCursor: string | null; hasMore: boolean; count: number };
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

  return useMutation<
    WatchlistItem,
    Error,
    {
      item_type: string;
      item_value: string;
      label?: string;
      track_sentiment?: boolean;
      volume_threshold?: number;
      min_severity?: string;
    }
  >({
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

  return useMutation<
    WatchlistItem,
    Error,
    {
      id: string;
      label?: string;
      enabled?: boolean;
      track_sentiment?: boolean;
      volume_threshold?: number;
      min_severity?: string;
    }
  >({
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
    mutationFn: (id) => apiClient<void>(`${RADAR_BASE}/watchlists/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['radar', 'watchlists'] });
      queryClient.invalidateQueries({ queryKey: ['radar', 'events', 'stats'] });
    },
  });
}

export function useRadarEvents(limit?: number) {
  return useQuery<CursorPaginated<RadarEvent>>({
    queryKey: ['radar', 'events', { limit }],
    queryFn: () =>
      apiClient<CursorPaginated<RadarEvent>>(
        `${RADAR_BASE}/events${limit ? `?limit=${limit}` : ''}`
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
        `${RADAR_BASE}/trends/${itemId}${hours ? `?hours=${hours}` : ''}`
      ),
    staleTime: 60_000,
    retry: false,
    enabled: !!itemId,
  });
}

// ---------------------------------------------------------------------------
// Scanner hooks
//
// These back the Quarantine, ScanStatus, ScanHistory, and NetworkHealth panels
// and the "Scan Now" action. The backend routes now exist
// (radar.controller.ts: GET /threats/global, /threats, /network, /scans/current,
// GET/POST /scans) and the response DTOs match these types field-for-field
// (radar-scan.dto.ts). Each query keeps a typed empty `initialData` so the
// panels never see `undefined`, with `initialDataUpdatedAt: 0` to mark that
// placeholder stale and fetch the real payload immediately on mount.
// ---------------------------------------------------------------------------

interface FlaggedAccount {
  handle: string;
  severity: string;
  automation_score: number;
  coordination_score: number;
  reason_summary: string | null;
  flagged_at: string | null;
}

interface FlaggedAccountListResponse {
  accounts: FlaggedAccount[];
}

interface RadarNetworkState {
  scanned_count: number;
  scan_coverage_pct: number | null;
  total_network_size: number | null;
  scanned_followers: number;
  scanned_following: number;
  followers_count: number;
  following_count: number;
  flagged_count: number;
  total_followers: number | null;
  total_following: number | null;
}

interface RadarScanStatus {
  status: 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';
  requested_at: string | null;
  completed_at: string | null;
  accounts_discovered: number | null;
  flagged_accounts: number | null;
}

interface RadarScanReportEntry {
  scan_id: string;
  started_at: string;
  accounts_scanned: number;
  threats_found: number;
  duration_ms: number;
}

const EMPTY_FLAGGED_ACCOUNT_LIST: FlaggedAccountListResponse = { accounts: [] };

const EMPTY_RADAR_NETWORK: RadarNetworkState = {
  scanned_count: 0,
  scan_coverage_pct: null,
  total_network_size: null,
  scanned_followers: 0,
  scanned_following: 0,
  followers_count: 0,
  following_count: 0,
  flagged_count: 0,
  total_followers: null,
  total_following: null,
};

const EMPTY_RADAR_SCAN_STATUS: RadarScanStatus = {
  status: 'idle',
  requested_at: null,
  completed_at: null,
  accounts_discovered: null,
  flagged_accounts: null,
};

const EMPTY_RADAR_SCAN_REPORT: RadarScanReportEntry[] = [];

export function useRadarGlobalThreats() {
  return useQuery<FlaggedAccountListResponse>({
    queryKey: ['radar', 'threats', 'global'],
    queryFn: () => apiClient<FlaggedAccountListResponse>(`${RADAR_BASE}/threats/global`),
    initialData: EMPTY_FLAGGED_ACCOUNT_LIST,
    initialDataUpdatedAt: 0,
    staleTime: 60_000,
    retry: false,
  });
}

export function useRadarThreats() {
  return useQuery<FlaggedAccountListResponse>({
    queryKey: ['radar', 'threats', 'personal'],
    queryFn: () => apiClient<FlaggedAccountListResponse>(`${RADAR_BASE}/threats`),
    initialData: EMPTY_FLAGGED_ACCOUNT_LIST,
    initialDataUpdatedAt: 0,
    staleTime: 60_000,
    retry: false,
  });
}

export function useRadarNetwork() {
  return useQuery<RadarNetworkState>({
    queryKey: ['radar', 'network'],
    queryFn: () => apiClient<RadarNetworkState>(`${RADAR_BASE}/network`),
    initialData: EMPTY_RADAR_NETWORK,
    initialDataUpdatedAt: 0,
    staleTime: 60_000,
    retry: false,
  });
}

export function useRadarScanStatus() {
  return useQuery<RadarScanStatus>({
    queryKey: ['radar', 'scan', 'status'],
    queryFn: () => apiClient<RadarScanStatus>(`${RADAR_BASE}/scans/current`),
    initialData: EMPTY_RADAR_SCAN_STATUS,
    initialDataUpdatedAt: 0,
    staleTime: 15_000,
    retry: false,
  });
}

export function useRadarScanReport() {
  return useQuery<RadarScanReportEntry[]>({
    queryKey: ['radar', 'scan', 'report'],
    queryFn: () => apiClient<RadarScanReportEntry[]>(`${RADAR_BASE}/scans`),
    initialData: EMPTY_RADAR_SCAN_REPORT,
    initialDataUpdatedAt: 0,
    staleTime: 30_000,
    retry: false,
  });
}

export function useRequestRadarScan() {
  const queryClient = useQueryClient();

  // POST /v1/radar/scans runs a scan synchronously and returns the resulting
  // status. Invalidate the scan status/history AND the threat + network feeds,
  // all of which the scan updates.
  return useMutation<RadarScanStatus, Error, void>({
    mutationFn: () => apiClient<RadarScanStatus>(`${RADAR_BASE}/scans`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['radar', 'scan'] });
      queryClient.invalidateQueries({ queryKey: ['radar', 'threats'] });
      queryClient.invalidateQueries({ queryKey: ['radar', 'network'] });
    },
  });
}

export type {
  WatchlistItem,
  RadarEvent,
  RadarEventStats,
  RadarTrendDataPoint,
  FlaggedAccount,
  RadarNetworkState,
  RadarScanStatus,
  RadarScanReportEntry,
};
