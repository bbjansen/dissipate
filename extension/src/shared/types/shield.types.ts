/** Severity levels — determines notification behavior and visual treatment. */
export type ShieldSeverity = 'critical' | 'high' | 'medium' | 'low';

/** Alert type enums matching the Shield worker output. */
export type ShieldAlertType =
  | 'shield_bot_follower'
  | 'shield_campaign_exposure'
  | 'shield_suspicious_interaction'
  | 'shield_new_threat_follower'
  | 'shield_graph_scan_complete';

/**
 * Shield alert message received via WebSocket from the push notification service.
 * Schema matches the Shield worker output message defined in the spec.
 */
export interface ShieldAlertMessage {
  user_id: string;
  alert_type: ShieldAlertType;
  severity: ShieldSeverity;
  title: string;
  body: string;
  entity_id: string;
  entity_type: 'account' | 'campaign';
  action_url: string;
  channels: Array<'web_push' | 'extension'>;
  metadata: {
    scores: {
      automation: number;
      coordination: number;
    };
    relationship: string;
    campaign_id: string | null;
  };
  created_at: string;
}

/**
 * Flagged account entry returned by GET /v1/shield/flagged-accounts.
 * The API returns HMAC-hashed author IDs so the extension can match
 * against its own HMAC'd observation data.
 */
export interface FlaggedAccount {
  author_id_hash: string;
  severity: ShieldSeverity;
  automation_score: number;
  coordination_score: number;
  campaign_ids: string[];
  flagged_at: string;
  reason_summary: string;
}

/**
 * Compact cache entry stored in chrome.storage.local.
 * Stripped down from FlaggedAccount for fast lookup.
 */
export interface FlaggedAccountCacheEntry {
  s: ShieldSeverity;             // severity
  a: number;                     // automation_score
  c: number;                     // coordination_score
  r: string;                     // reason_summary
  cam: string[];                 // campaign_ids
}

/**
 * The full cache structure stored under `dissipate_flagged_accounts`.
 * Keys are HMAC-hashed author IDs.
 */
export type FlaggedAccountCache = Record<string, FlaggedAccountCacheEntry>;

/**
 * Interaction report sent to POST /v1/shield/interactions.
 */
export interface InteractionReport {
  platform: 'x_twitter';
  target_author_id_hash: string;
  target_post_id_hash: string;
  interaction_type: 'reply' | 'like' | 'retweet' | 'quote';
  observed_at: string;
}

/**
 * WebSocket message envelope. The gateway sends JSON messages
 * with a `type` discriminator.
 */
export interface WsMessage {
  type: 'shield_alert' | 'ping' | 'auth_success' | 'auth_error';
  payload?: ShieldAlertMessage;
}

/**
 * Message types for communication between content script and service worker.
 */
export interface ShieldCacheQuery {
  type: 'SHIELD_CHECK_ACCOUNT';
  payload: { author_id_hash: string };
}

export interface ShieldCacheResponse {
  flagged: boolean;
  entry: FlaggedAccountCacheEntry | null;
}

export interface ShieldCacheBulkQuery {
  type: 'SHIELD_CHECK_ACCOUNTS_BULK';
  payload: { author_id_hashes: string[] };
}

export interface ShieldCacheBulkResponse {
  results: Record<string, FlaggedAccountCacheEntry>;
}
