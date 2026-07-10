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
 *   - MessagePolicy  — sender-identity gating + URL/JWT validators
 *   - ConfigManager  — bundle of read-only getters consumed by other modules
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

// Collector identity (enrollment)
export {
  getCollectorHash,
  getCollectorId,
  clearCollectorIdentity,
  ensureCollectorEnrolled,
} from './collector';
export type { EnrollOptions, EnrollResult } from './collector';

// Runtime flags
export { getDebugMode, setDebugMode } from './runtime-flags';

// Message policy — sender gating + value validators
export {
  authoriseMessage,
  classifySender,
  validateApiBaseUrl,
  validateJwtToken,
  PRIVILEGED_MESSAGE_TYPES,
  CONTENT_SCRIPT_MESSAGE_TYPES,
} from './message-policy';
export type {
  AuthorisationResult,
  SenderInspection,
  SenderClass,
  ApiBaseUrlValidation,
  ApiBaseUrlRejection,
  JwtValidation,
  JwtRejection,
} from './message-policy';

// ConfigManagerLike — pre-bundled facade for cross-module consumption
export { configManager, type ConfigManagerLike } from './manager';

// Handlers
export { configHandlers } from './handlers';
export type { HandlerResult, HandlerMap } from './handlers';
