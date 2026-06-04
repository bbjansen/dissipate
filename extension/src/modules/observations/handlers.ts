/// <reference types="chrome"/>
/**
 * Message handlers for the observations module.
 *
 * Registers handlers for:
 *   - `COLLECT_OBSERVATION`  — pseudonymise + store a single raw observation
 *   - `GET_OBSERVATION_STATS` — return aggregate counts from the local DB
 */

import { defineHandlers } from '../../messaging/handler-registry';
import { importHmacKey } from '../../shared/crypto/hmac';

import { pseudonymize } from './hasher';
import type { RawObservation, StoredObservation } from './types';

// ---------------------------------------------------------------------------
// Dependency injection types — callers supply these at wire-up time.
// ---------------------------------------------------------------------------

export interface ObservationHandlerDeps {
  getHmacKeyBytes: () => Promise<ArrayBuffer | null>;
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
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

export function createObservationHandlers(deps: ObservationHandlerDeps) {
  return defineHandlers({
    /**
     * `COLLECT_OBSERVATION` — accepts a single `RawObservation` (already
     * batched by the collector), pseudonymises it, and persists it locally.
     */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- _ctx present for router type compat
    COLLECT_OBSERVATION: async (msg: { type: string; payload: unknown }, _ctx?: unknown) => {
      const raw = msg.payload as RawObservation;

      const keyBytes = await deps.getHmacKeyBytes();
      if (!keyBytes) {
        throw new Error('HMAC key not available — cannot pseudonymise observation');
      }

      const hmacKey = await importHmacKey(keyBytes);
      const stored = await pseudonymize(raw, hmacKey);

      await deps.upsertAccount({
        author_id_hash: stored.author_id_hash,
        platform: stored.platform,
        first_seen_at: stored.observed_at,
        last_seen_at: stored.observed_at,
        obs_count: 0,
        followers: stored.followers,
        following: stored.following,
        location: stored.location,
      });
      await deps.incrementObsCount(stored.author_id_hash);
      await deps.upsertObservation(stored);

      return { stored: true, post_id_hash: stored.post_id_hash };
    },

    /**
     * `GET_OBSERVATION_STATS` — returns high-level aggregate counts for the
     * popup and diagnostics module.
     */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- params present for router type compat; handler does not use them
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
