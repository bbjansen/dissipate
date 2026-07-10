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

import { defineHandlers, type HandlerMap } from '../../messaging/handler-registry';

import { apiBaseUrlStore } from '../../storage/kv/namespaces/auth-keys.kv';

import { getJwtToken, setJwtToken, clearJwtToken } from './auth';
import { getCollectorHash } from './collector';
import { keyManager } from './key-manager';
import { configManager } from './manager';
import { validateApiBaseUrl } from './message-policy';
import { getDebugMode, setDebugMode } from './runtime-flags';
import { getTier, setTier, broadcastTierChange } from './tier';
import { VALID_TIERS } from './types';
import type { Tier } from './types';
import type { ConfigSnapshot } from './types';

// ── Handler result type ───────────────────────────────────────────────────────

export interface HandlerResult {
  ok: boolean;
  data?: unknown;
  error?: string;
}

export type { HandlerMap };

// ── Individual handlers ───────────────────────────────────────────────────────

async function handleGetConfig(): Promise<HandlerResult> {
  try {
    const [tier, debugMode, hasHmacKey, authToken, apiBaseUrl, collectorHash] = await Promise.all([
      getTier(),
      getDebugMode(),
      keyManager.has(),
      getJwtToken(),
      configManager.getApiBaseUrl(),
      getCollectorHash(),
    ]);

    const snapshot: ConfigSnapshot = {
      tier,
      debugMode,
      hasHmacKey,
      authToken,
      apiBaseUrl,
      collectorHash,
    };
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

async function handleRotateKeys(): Promise<HandlerResult> {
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

async function handleSetApiBaseUrl(payload: unknown): Promise<HandlerResult> {
  // Same host-allowlist validation as the dashboard handshake path.
  const validation = validateApiBaseUrl(payload);
  if (!validation.ok) {
    return { ok: false, error: validation.reason };
  }
  try {
    await apiBaseUrlStore.set(validation.normalised);
    return { ok: true, data: { apiBaseUrl: validation.normalised } };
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

async function handleClearJwtToken(): Promise<HandlerResult> {
  try {
    await clearJwtToken();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

// ── Handler registry ──────────────────────────────────────────────────────────

export const configHandlers = defineHandlers({
  GET_CONFIG: async () => handleGetConfig(),
  SET_TIER: async (msg) => handleSetTier((msg as { payload?: unknown }).payload),
  ROTATE_KEYS: async () => handleRotateKeys(),
  SET_DEBUG_MODE: async (msg) => handleSetDebugMode((msg as { payload?: unknown }).payload),
  SET_API_BASE_URL: async (msg) => handleSetApiBaseUrl((msg as { payload?: unknown }).payload),
  SET_JWT_TOKEN: async (msg) => handleSetJwtToken((msg as { payload?: unknown }).payload),
  CLEAR_JWT_TOKEN: async () => handleClearJwtToken(),
});
