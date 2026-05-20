export interface GraphSummaryResponse {
  user_id: string;
  followers_count: number;
  following_count: number;
  flagged_count: number;
  last_synced_at: string | null;
  sync_status: 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';
}

export interface FlaggedAccountResponse {
  target_author_id: string;
  screen_name: string | null;
  relationship: string;
  automation_score: number | null;
  coordination_score: number | null;
  discovered_at: string;
}

/** Response wrapper matching the extension's FlaggedAccount type. */
export interface FlaggedAccountsEnvelope {
  accounts: ExtensionFlaggedAccount[];
}

/** Shape consumed by the browser extension — see extension/src/shared/types/shield.types.ts */
export interface ExtensionFlaggedAccount {
  handle: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  automation_score: number;
  coordination_score: number;
  campaign_ids: string[];
  flagged_at: string;
  reason_summary: string;
}

export interface GraphSyncStatusResponse {
  status: 'idle' | 'pending' | 'in_progress' | 'complete' | 'failed';
  requested_at: string | null;
  completed_at: string | null;
  accounts_discovered: number | null;
  flagged_accounts: number | null;
}
