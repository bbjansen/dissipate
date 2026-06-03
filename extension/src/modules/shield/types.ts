/**
 * Shield module types.
 *
 * Re-exports the canonical types from the shared layer and adds
 * module-level types specific to the shield decomposition.
 */
export type {
  ShieldSeverity,
  ShieldAlertType,
  ShieldAlertMessage,
  FlaggedAccount,
  FlaggedAccountCacheEntry,
  FlaggedAccountCache,
  InteractionReport,
  WsMessage,
  ShieldCacheQuery,
  ShieldCacheResponse,
  ShieldCacheBulkQuery,
  ShieldCacheBulkResponse,
} from '../../shared/types/shield.types';

// ── Module-level types ─────────────────────────────────────────────────────

/**
 * A resolved shield decision for a post/account node.
 */
export interface ShieldDecision {
  /** Whether the account is flagged at all. */
  flagged: boolean;
  /** The compact cache entry (null if not flagged). */
  entry: import('../../shared/types/shield.types').FlaggedAccountCacheEntry | null;
}

/**
 * In-memory cache entry with TTL bookkeeping.
 */
export interface ShieldCacheEntry {
  entry: import('../../shared/types/shield.types').FlaggedAccountCacheEntry | null;
  ts: number;
}

/**
 * Score payload as delivered via the WebSocket score sync channel.
 */
export interface ShieldScorePayload {
  author_id_hash: string;
  automation_score: number | null;
  coordination_score: number | null;
  updated_at: string;
}

/**
 * Callback invoked by the feed observer when a new post node becomes visible.
 */
export type PostVisibleCallback = (node: Element) => void;
