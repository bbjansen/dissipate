/// <reference types="chrome"/>
/**
 * Message handlers for the observations module.
 *
 * Registers handlers for:
 *   - `COLLECT_OBSERVATION`  — pseudonymise + store a single raw observation
 *   - `OBSERVATION_BATCH`    — pseudonymise + store an array of raw observations
 *                              (the interceptor's real path), then upload if the
 *                              tier permits
 *   - `GET_OBSERVATION_STATS` — return aggregate counts from the local DB
 *
 * Tier semantics (ADR-010): ALL tiers store locally; only tier >= 2 uploads.
 * Tier 1 is local-only (zero network) so it never enqueues.
 */

import { defineHandlers } from '../../messaging/handler-registry';
import { ObservationBatchMessage } from '../../shared/validation/messages';

import { pseudonymize } from './hasher';
import type { RawObservation, StoredObservation } from './types';
import { enqueueUpload } from './upload';

// ---------------------------------------------------------------------------
// Dependency injection types — callers supply these at wire-up time.
// ---------------------------------------------------------------------------

export interface ObservationHandlerDeps {
  /**
   * The HMAC pseudonymization key as a WebCrypto CryptoKey. It is
   * non-extractable (ADR-006) and used directly via subtle.sign — the handler
   * must NOT try to read raw bytes (they are never stored, precisely because
   * the key is non-extractable).
   */
  getHmacKey: () => Promise<CryptoKey | null>;
  /** upsert StoredObservation */
  upsertObservation: (obs: StoredObservation) => Promise<void>;
  /** upsert/increment account */
  upsertAccount: (account: {
    author_id_hash: string;
    platform: string;
    first_seen_at: string;
    last_seen_at: string;
    obs_count: number;
    followers: number | null;
    following: number | null;
    location: string | null;
  }) => Promise<void>;
  incrementObsCount: (authorIdHash: string) => Promise<void>;
  /** return total observation count */
  countObservations: () => Promise<number>;
  /** return total account count */
  countAccounts: () => Promise<number>;
  /** current consent tier (1 local-only, 2 sync, 3 aggregated) */
  getTier: () => Promise<number>;
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

export function createObservationHandlers(deps: ObservationHandlerDeps) {
  /**
   * Pseudonymise one raw observation and persist it locally (account + row).
   * Shared by the single- and batch-collect paths. Returns the StoredObservation.
   */
  async function storeOne(raw: RawObservation, hmacKey: CryptoKey): Promise<StoredObservation> {
    const stored = await pseudonymize(raw, hmacKey);
    await deps.upsertAccount({
      author_id_hash: stored.platform_author_id,
      platform: stored.platform,
      first_seen_at: stored.observed_at,
      last_seen_at: stored.observed_at,
      obs_count: 0,
      followers: stored.followers,
      following: stored.following,
      location: stored.location,
    });
    await deps.incrementObsCount(stored.platform_author_id);
    await deps.upsertObservation(stored);
    return stored;
  }

  return defineHandlers({
    /**
     * `COLLECT_OBSERVATION` — accepts a single `RawObservation`, pseudonymises
     * it, and persists it locally.
     */
    COLLECT_OBSERVATION: async (msg: { type: string; payload: unknown }, _ctx?: unknown) => {
      const hmacKey = await deps.getHmacKey();
      if (!hmacKey) {
        throw new Error('HMAC key not available — cannot pseudonymise observation');
      }
      const stored = await storeOne(msg.payload as RawObservation, hmacKey);
      return { stored: true, platform_post_id: stored.platform_post_id };
    },

    /**
     * `OBSERVATION_BATCH` — the interceptor's real path: an array of raw
     * observations. Store every item locally (all tiers), then enqueue an
     * upload ONLY for tier >= 2 (tier 1 = local-only, zero network).
     */
    OBSERVATION_BATCH: async (msg: { type: string; payload: unknown }, _ctx?: unknown) => {
      const parsed = ObservationBatchMessage.safeParse(msg);
      if (!parsed.success) {
        throw new Error(`OBSERVATION_BATCH validation failed: ${parsed.error.message}`);
      }
      const batch = parsed.data.payload as RawObservation[];
      if (batch.length === 0) return { stored: 0, enqueued: 0 };

      const hmacKey = await deps.getHmacKey();
      if (!hmacKey) {
        throw new Error('HMAC key not available — cannot pseudonymise observations');
      }

      const stored: StoredObservation[] = [];
      for (const raw of batch) {
        stored.push(await storeOne(raw, hmacKey));
      }

      // Tier gate: only sync tiers (>= 2) upload. Tier 1 stores locally only.
      let enqueued = 0;
      const tier = await deps.getTier();
      if (tier >= 2 && stored.length > 0) {
        enqueueUpload(stored);
        enqueued = stored.length;
      }

      return { stored: stored.length, enqueued };
    },

    /**
     * `GET_OBSERVATION_STATS` — returns high-level aggregate counts for the
     * popup and diagnostics module.
     */
    GET_OBSERVATION_STATS: async (_msg?: unknown, _ctx?: unknown) => {
      const [totalObservations, totalAccounts] = await Promise.all([
        deps.countObservations(),
        deps.countAccounts(),
      ]);
      return { totalObservations, totalAccounts };
    },
  });
}

/** Re-export defineHandlers for consumers that need to extend the map. */
export { defineHandlers };
