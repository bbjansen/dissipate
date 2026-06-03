/**
 * Shield message handlers — registered into the messaging router.
 *
 * Covers:
 *  - GET_SHIELD_DECISION  — look up a handle in the score cache
 *  - SHIELD_FEEDBACK      — record user feedback on a flagged account
 *  - INVALIDATE_SHIELD_CACHE — evict a specific handle from all cache layers
 */

import { defineHandlers } from '../../messaging/handler-registry';

import { get, invalidate } from './score-cache';
import type { ShieldDecision } from './types';

// ── Handler implementations ───────────────────────────────────────────────

/**
 * GET_SHIELD_DECISION: look up a handle in the score cache and return the
 * resolved decision (flagged | null).
 *
 * payload: { handle: string }
 */
async function handleGetShieldDecision(msg: {
  type: string;
  payload: { handle: string };
}): Promise<ShieldDecision> {
  const payload = (
    msg !== null && typeof msg === 'object' && 'payload' in msg
      ? msg.payload
      : msg
  ) as { handle: string };
  const { handle } = payload;
  const entry = get(handle);
  return {
    flagged: entry !== null,
    entry,
  };
}

/**
 * SHIELD_FEEDBACK: accept user-reported feedback on a flagged account.
 *
 * For now, feedback is fire-and-forget: it triggers a cache invalidation so
 * the next lookup re-fetches from the service worker.
 *
 * payload: { handle: string; verdict: 'correct' | 'incorrect' }
 */
async function handleShieldFeedback(msg: {
  type: string;
  payload: { handle: string; verdict: 'correct' | 'incorrect' };
}): Promise<{ ok: boolean }> {
  const payload = (
    msg !== null && typeof msg === 'object' && 'payload' in msg
      ? msg.payload
      : msg
  ) as { handle: string; verdict: 'correct' | 'incorrect' };
  const { handle } = payload;
  invalidate(handle);
  return { ok: true };
}

/**
 * INVALIDATE_SHIELD_CACHE: remove a specific handle from both cache layers.
 *
 * payload: { handle: string }
 */
async function handleInvalidateShieldCache(msg: {
  type: string;
  payload: { handle: string };
}): Promise<{ ok: boolean }> {
  const payload = (
    msg !== null && typeof msg === 'object' && 'payload' in msg
      ? msg.payload
      : msg
  ) as { handle: string };
  const { handle } = payload;
  invalidate(handle);
  return { ok: true };
}

// ── Exported handler map ──────────────────────────────────────────────────

export const shieldHandlers = defineHandlers({
  GET_SHIELD_DECISION: handleGetShieldDecision as Parameters<typeof defineHandlers>[0][string],
  SHIELD_FEEDBACK: handleShieldFeedback as Parameters<typeof defineHandlers>[0][string],
  INVALIDATE_SHIELD_CACHE: handleInvalidateShieldCache as Parameters<typeof defineHandlers>[0][string],
});
