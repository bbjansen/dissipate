/// <reference types="chrome"/>

/**
 * Discriminated union for all message types flowing through the extension's
 * chrome.runtime.onMessage channel.
 */
export type MessageEnvelope =
  | { type: 'OBSERVATION_BATCH'; payload: unknown }
  | { type: 'SELECTOR_VALIDATION'; payload: unknown }
  | { type: 'LOOKUP_IDENTITY'; payload: { hash: string } }
  | { type: 'BULK_LOOKUP_IDENTITIES'; payload: { hashes: string[] } }
  | { type: 'GET_STATS'; payload: unknown }
  | { type: 'CLEAR_DATA'; payload: unknown }
  | { type: 'SET_API_BASE_URL'; payload: string }
  | { type: 'SET_TIER'; payload: 1 | 2 | 3 }
  | { type: 'SET_DEBUG'; payload: boolean }
  | { type: 'RPC'; payload: { method: string; params?: Record<string, unknown> } }
  | { type: 'SHIELD_CHECK_ACCOUNT'; payload: { handle: string } }
  | { type: 'SHIELD_CHECK_ACCOUNTS_BULK'; payload: { handles: string[] } }
  | { type: 'SHIELD_GET_STATUS'; payload: unknown }
  | { type: 'SHIELD_FORCE_SYNC'; payload: unknown }
  | { type: 'SHIELD_RECONNECT'; payload: unknown }
  | { type: 'SET_JWT_TOKEN'; payload: string }
  | { type: 'CLEAR_JWT_TOKEN'; payload: unknown }
  | { type: 'SHIELD_REPORT_INTERACTION'; payload: {
      platform: string;
      target_author_id_hash: string;
      target_post_id_hash: string;
      interaction_type: string;
      observed_at: string;
    } }
  | { type: 'SHIELD_LOOKUP_SCORES'; payload: { authorId: string } }
  | { type: 'SHIELD_COUNT_IDENTICAL'; payload: { authorId: string; textHash: string } }
  | { type: 'SHIELD_AUDIT_LOG'; payload: {
      events: Array<{
        post_id: string;
        rule_id: string;
        rule_type: string;
        action: string;
        matched_value: string;
      }>;
    } }
  | { type: 'SHIELD_AUDIT_STATS'; payload: unknown }
  | { type: 'SHIELD_SYNC_SCORES'; payload: unknown }
  | { type: string; payload: unknown }; // Fallback for unknown message types

export interface RoutingResult {
  handled: boolean;
  error?: string;
  data?: unknown;
}

export interface DebugStats {
  uniqueAuthors: number;
  duplicateObservations: number;
  dbSizeRows: number;
  hmacKeyPresent: boolean;
  collectorHashFull: string | null;
  apiBaseUrl: string;
  lastUploadError: string | null;
  storageBytes: number;
}

export interface ExtensionStats {
  totalObservations: number;
  todayObservations: number;
  weekObservations: number;
  topPlatforms: Array<{ platform: string; count: number }>;
  coordinationAlerts: number;
  backendAlerts: number;
  lastSyncTime: string | null;
  pendingSync: number;
  tier: 1 | 2 | 3;
  collectorHash: string | null;
  apiBaseUrl: string;
  extensionVersion: string;
  debug: boolean;
  debugStats: DebugStats | null;
}

export const EXTENSION_VERSION = '0.1.0';
export const DEFAULT_DP_EPSILON = 0.5;
