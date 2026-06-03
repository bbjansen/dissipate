/**
 * Public API for the config module.
 *
 * Only this file should be imported by code outside
 * extension/src/modules/config/. Internal files may import each other
 * directly.
 *
 * Concerns:
 *   - Types          — Tier, AuthState, ConfigSnapshot
 *   - KeyManager     — HMAC installation key lifecycle (IDB-backed)
 *   - Auth           — JWT read/write/clear (session storage)
 *   - Tier           — tier read/write + change events
 *   - RuntimeFlags   — debug-mode toggles
 *   - Handlers       — message handler map for the service worker router
 */

// Types
export type { Tier, AuthState, ConfigSnapshot } from './types';
export { VALID_TIERS } from './types';

// Key manager
export { KeyManager, keyManager } from './key-manager';

// Auth
export { getJwtToken, setJwtToken, clearJwtToken } from './auth';

// Tier
export { getTier, setTier, broadcastTierChange, onTierChange } from './tier';

// Runtime flags
export { getDebugMode, setDebugMode } from './runtime-flags';

// Handlers
export { configHandlers, defineHandlers } from './handlers';
export type { HandlerResult, HandlerMap } from './handlers';
