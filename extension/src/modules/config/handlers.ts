/**
 * handlers.ts — Message handlers for config-module concerns.
 *
 * Exposes a handler map for the message types this module owns:
 *   GET_CONFIG     — returns a ConfigSnapshot
 *   SET_TIER       — validates + persists tier, broadcasts change
 *   ROTATE_KEYS    — generates a new HMAC key and persists it
 *   SET_DEBUG_MODE — toggles debug mode
 *
 * Each handler is a pure async function: (payload) => Promise<HandlerResult>.
 * The handler map is constructed via defineHandlers() and re-exported so
 * the service-worker message router can spread it into its switch-table
 * equivalent during Phase 6 wiring.
 *
 * Note: SET_TIER and the other privileged types are already gated by
 * message-policy.ts in the service worker. Handlers here assume the policy
 * has already allowed the message.
 */

import type { Tier } from './types';
import { VALID_TIERS } from './types';
import type { ConfigSnapshot } from './types';
import { getTier, setTier, broadcastTierChange } from './tier';
import { getDebugMode, setDebugMode } from './runtime-flags';
import { getJwtToken, setJwtToken, clearJwtToken } from './auth';
import { keyManager } from './key-manager';

// ── Handler result type ───────────────────────────────────────────────────────

export interface HandlerResult {
  ok: boolean;
  data?: unknown;
  error?: string;
}

// ── defineHandlers helper ─────────────────────────────────────────────────────

/**
 * Type-safe wrapper that builds a handler map. Exists here because the
 * messaging/handler-registry module has not been scaffolded yet (Phase 7).
 * When that module lands, this can be replaced with its defineHandlers import.
 */
export type HandlerMap = Record<string, (payload: unknown) => Promise<HandlerResult>>;

export function defineHandlers(map: HandlerMap): HandlerMap {
  return map;
}

// ── Individual handlers ───────────────────────────────────────────────────────

async function handleGetConfig(_payload: unknown): Promise<HandlerResult> {
  try {
    const [tier, debugMode, hasHmacKey, authToken] = await Promise.all([
      getTier(),
      getDebugMode(),
      keyManager.has(),
      getJwtToken(),
    ]);

    const snapshot: ConfigSnapshot = { tier, debugMode, hasHmacKey, authToken };
    return { ok: true, data: snapshot };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

async function handleSetTier(payload: unknown): Promise<HandlerResult> {
  const tier = payload as Tier;
  if (!VALID_TIERS.includes(tier)) {
    return {
      ok: false,
      error: `Invalid tier: ${String(tier)}. Must be 1, 2, or 3.`,
    };
  }
  try {
    await setTier(tier);
    broadcastTierChange(tier);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

async function handleRotateKeys(_payload: unknown): Promise<HandlerResult> {
  try {
    await keyManager.rotate();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

async function handleSetDebugMode(payload: unknown): Promise<HandlerResult> {
  if (typeof payload !== 'boolean') {
    return { ok: false, error: 'SET_DEBUG_MODE payload must be a boolean' };
  }
  try {
    await setDebugMode(payload);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

async function handleSetJwtToken(payload: unknown): Promise<HandlerResult> {
  try {
    await setJwtToken(payload);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

async function handleClearJwtToken(_payload: unknown): Promise<HandlerResult> {
  try {
    await clearJwtToken();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

// ── Handler registry ──────────────────────────────────────────────────────────

export const configHandlers = defineHandlers({
  GET_CONFIG: handleGetConfig,
  SET_TIER: handleSetTier,
  ROTATE_KEYS: handleRotateKeys,
  SET_DEBUG_MODE: handleSetDebugMode,
  SET_JWT_TOKEN: handleSetJwtToken,
  CLEAR_JWT_TOKEN: handleClearJwtToken,
});
