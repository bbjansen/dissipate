/**
 * Public types for the diagnostics module.
 *
 * DebugStats    — snapshot of internal state emitted by collectDebugStats().
 * ExtensionStats — full stats snapshot shown in the popup UI.
 * AuditEvent    — a single filter-audit record (re-exported from background layer
 *                 to avoid cross-module coupling; callers use this type).
 * BadgeState    — value object describing what the extension action badge should show.
 */

// ---------------------------------------------------------------------------
// DebugStats
// ---------------------------------------------------------------------------

/**
 * A point-in-time snapshot of internal extension state useful for debugging.
 * Only produced when debug mode is enabled.
 */
export interface DebugStats {
  /** Number of distinct author_id_hash values across all local observations. */
  uniqueAuthors: number;
  /** Number of observations that share a post_id_hash with at least one other row. */
  duplicateObservations: number;
  /** Total number of rows across the observations + accounts tables. */
  dbSizeRows: number;
  /** Whether a valid HMAC key is available in the key store. */
  hmacKeyPresent: boolean;
  /** Full collector hash string, or null if not yet configured. */
  collectorHashFull: string | null;
  /** Configured API base URL. */
  apiBaseUrl: string;
  /** Last upload error message stored in chrome.storage.local, or null. */
  lastUploadError: string | null;
  /** chrome.storage.local usage in bytes. */
  storageBytes: number;
}

// ---------------------------------------------------------------------------
// AuditEvent
// ---------------------------------------------------------------------------

/**
 * A single record in the filter-audit log.
 * Mirrors the shape stored in the filter_audit SQLite table.
 */
export interface AuditEvent {
  /** HMAC-hashed post ID (pseudonymised before storage). */
  post_id_hash: string;
  /** Identifier of the rule that triggered this event. */
  rule_id: string;
  /** Category of the rule (e.g. "keyword", "account", "coordination"). */
  rule_type: string;
  /** Action taken (e.g. "hide", "flag", "warn"). */
  action: string;
  /** The raw value that matched the rule (keyword text, handle, etc.). */
  matched_value: string;
  /** ISO-8601 timestamp of when the event was created. */
  created_at: string;
}

// ---------------------------------------------------------------------------
// ExtensionStats
// ---------------------------------------------------------------------------

/**
 * Full statistics snapshot surfaced to the popup UI.
 * Produced by the GET_STATS handler and rendered by popup.ts.
 */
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
  dashboardUrl: string;
  extensionVersion: string;
  debug: boolean;
  debugStats: DebugStats | null;
}

// ---------------------------------------------------------------------------
// BadgeState
// ---------------------------------------------------------------------------

/**
 * Describes the desired state of the browser-action badge icon.
 *
 * When `count` is 0 the badge should be cleared (empty text).
 * When `count` is positive the badge shows the count capped at 99+.
 */
export interface BadgeState {
  /** Combined alert count (local + backend). */
  count: number;
  /** Background colour of the badge (CSS hex or named colour). */
  color: string;
}
