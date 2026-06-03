/**
 * handlers.ts — Message handlers for config-module concerns.
 *
 * Exposes a handler map for the message types this module owns:
 *   GET_CONFIG     — returns a ConfigSnapshot
 *   SET_TIER       — validates + persists tier, broadcasts change
 *   ROTATE_KEYS    — generates a new HMAC key and persists it
 *   SET_DEBUG_MODE — toggles debug mode
 *   SET_JWT_TOKEN  — stores the JWT token
 *   CLEAR_JWT_TOKEN — clears the JWT token
 *
 * Each handler accepts either a raw payload value (for direct testing) or a
 * full MessageEnvelope (when called via the router). The router passes the
 * full envelope as the first argument; tests may pass the payload directly.
 *
 * Note: SET_TIER and other privileged types are gated by message-policy.ts in
 * the service worker. Handlers here assume the policy has already allowed the
 * message through.
 */

import type { Tier } from './types';
import { VALID_TIERS } from './types';
import type { ConfigSnapshot } from './types';
import { getTier, setTier, broadcastTierChange } from './tier';
import { getDebugMode, setDebugMode } from './runtime-flags';
import { getJwtToken, setJwtToken, clearJwtToken } from './auth';
import { keyManager } from './key-manager';
import type { HandlerMap } from '../../messaging/handler-registry';

// ── Handler result type ───────────────────────────────────────────────────────

export interface HandlerResult {
  ok: boolean;
  data?: unknown;
  error?: string;
}

export type { HandlerMap };

// ── Payload extraction ────────────────────────────────────────────────────────

/**
 * Extracts the payload from a router message envelope or returns the value
 * directly when called from tests with a raw payload.
 */
function extractPayload(msgOrPayload: unknown): unknown {
  if (
    msgOrPayload !== null &&
    typeof msgOrPayload === 'object' &&
    'type' in (msgOrPayload as object) &&
    'payload' in (msgOrPayload as object)
  ) {
    return (msgOrPayload as { payload: unknown }).payload;
  }
  return msgOrPayload;
}

// ── Individual handlers ───────────────────────────────────────────────────────

async function handleGetConfig(_msgOrPayload: unknown): Promise<HandlerResult> {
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

async function handleSetTier(msgOrPayload: unknown): Promise<HandlerResult> {
  const tier = extractPayload(msgOrPayload) as Tier;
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

async function handleRotateKeys(_msgOrPayload: unknown): Promise<HandlerResult> {
  try {
    await keyManager.rotate();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

async function handleSetDebugMode(msgOrPayload: unknown): Promise<HandlerResult> {
  const payload = extractPayload(msgOrPayload);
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

async function handleSetJwtToken(msgOrPayload: unknown): Promise<HandlerResult> {
  const payload = extractPayload(msgOrPayload);
  try {
    await setJwtToken(payload);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

async function handleClearJwtToken(_msgOrPayload: unknown): Promise<HandlerResult> {
  try {
    await clearJwtToken();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

// ── Handler registry ──────────────────────────────────────────────────────────

export const configHandlers: HandlerMap = {
  GET_CONFIG: handleGetConfig as HandlerMap[string],
  SET_TIER: handleSetTier as HandlerMap[string],
  ROTATE_KEYS: handleRotateKeys as HandlerMap[string],
  SET_DEBUG_MODE: handleSetDebugMode as HandlerMap[string],
  SET_JWT_TOKEN: handleSetJwtToken as HandlerMap[string],
  CLEAR_JWT_TOKEN: handleClearJwtToken as HandlerMap[string],
};
