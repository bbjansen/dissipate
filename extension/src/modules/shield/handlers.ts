/**
 * Shield message handlers — registered into the messaging router.
 *
 * Covers:
 *  - GET_SHIELD_DECISION  — look up a handle in the score cache
 *  - SHIELD_FEEDBACK      — record user feedback on a flagged account
 *  - INVALIDATE_SHIELD_CACHE — evict a specific handle from all cache layers
 *
 * Import note: `defineHandlers` is imported from the messaging layer
 * (`../../messaging/handler-registry`). That module is created in Phase 4.
 * In this Phase 5 worktree it may not yet exist; the inline shim below keeps
 * TypeScript satisfied and will be replaced by the real import in Phase 6
 * when the composition root is wired.
 */

import { get, invalidate } from './score-cache';
import type { ShieldDecision } from './types';

// ── Local defineHandlers shim ─────────────────────────────────────────────
//
// This mirrors the signature from `messaging/handler-registry.ts` exactly so
// that the code compiles without modification when the real module is in place.
// Phase 6 will replace this with:
//   import { defineHandlers } from '../../messaging/handler-registry';

type AnyHandler = (msg: { type: string; payload: unknown }, ctx: { sender: unknown }) => Promise<unknown>;
type HandlerMap = Record<string, AnyHandler>;

function defineHandlers<H extends HandlerMap>(handlers: H): H {
  return handlers;
}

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
  const { handle } = msg.payload;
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
 * the next lookup re-fetches from the service worker. In a later phase this
 * can be forwarded to the API.
 *
 * payload: { handle: string; verdict: 'correct' | 'incorrect' }
 */
async function handleShieldFeedback(msg: {
  type: string;
  payload: { handle: string; verdict: 'correct' | 'incorrect' };
}): Promise<{ ok: boolean }> {
  const { handle } = msg.payload;
  // Invalidate cache so the overlay re-checks on next observation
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
  const { handle } = msg.payload;
  invalidate(handle);
  return { ok: true };
}

// ── Exported handler map ──────────────────────────────────────────────────

export const shieldHandlers = defineHandlers({
  GET_SHIELD_DECISION: handleGetShieldDecision as AnyHandler,
  SHIELD_FEEDBACK: handleShieldFeedback as AnyHandler,
  INVALIDATE_SHIELD_CACHE: handleInvalidateShieldCache as AnyHandler,
});
