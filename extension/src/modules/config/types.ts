/**
 * Shared types for the config module.
 *
 * These types are intentionally narrow: callers outside the module should
 * interact via the functions exported from index.ts, not raw storage.
 */

export type Tier = 1 | 2 | 3;

export const VALID_TIERS: readonly Tier[] = [1, 2, 3] as const;

export interface AuthState {
  /** Raw RS256 JWT string, or null if not authenticated. */
  token: string | null;
}

/**
 * Snapshot of all configuration values. Useful for callers that need to
 * read multiple values atomically (e.g. a GET_CONFIG handler).
 */
export interface ConfigSnapshot {
  tier: Tier;
  debugMode: boolean;
  hasHmacKey: boolean;
  authToken: string | null;
  /** Resolved API origin used for uploads / enrollment. */
  apiBaseUrl: string;
  /** Collector key sent as `X-API-Key`, or null when not yet enrolled. */
  collectorHash: string | null;
}
