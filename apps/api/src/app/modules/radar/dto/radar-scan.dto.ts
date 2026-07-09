// Response shapes for the Radar scanning endpoints. These mirror the
// dashboard contract in
// apps/dashboard/src/features/radar/hooks/use-radar-rpc.ts exactly — the
// dashboard's apiClient unwraps the JSON body directly into these types, so
// the field names and nullability must match verbatim.

export interface FlaggedAccountResponse {
  handle: string;
  severity: string;
  automation_score: number;
  coordination_score: number;
  reason_summary: string | null;
  flagged_at: string | null;
}

export interface FlaggedAccountListResponse {
  accounts: FlaggedAccountResponse[];
}

export interface RadarNetworkStateResponse {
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

export interface RadarScanStatusResponse {
  status: 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';
  requested_at: string | null;
  completed_at: string | null;
  accounts_discovered: number | null;
  flagged_accounts: number | null;
}

export interface RadarScanReportEntryResponse {
  scan_id: string;
  started_at: string;
  accounts_scanned: number;
  threats_found: number;
  duration_ms: number;
}
