/**
 * Shield module — public API.
 *
 * All external consumers (entry points, other modules via messages) should
 * import from this file only. Never import directly from internal files such
 * as `score-cache.ts` or `overlay-renderer.ts`.
 */

// ── Types ─────────────────────────────────────────────────────────────────

export type {
  ShieldSeverity,
  ShieldAlertMessage,
  FlaggedAccountCacheEntry,
  FlaggedAccountCache,
  ShieldDecision,
  ShieldCacheEntry,
  ShieldScorePayload,
  PostVisibleCallback,
} from './types';

// ── Score cache ───────────────────────────────────────────────────────────

export {
  get as getShieldScore,
  set as setShieldScore,
  invalidate as invalidateShieldScore,
  bulkSet as bulkSetShieldScores,
  clearLocalLayer as clearShieldLocalCache,
  getStats as getShieldCacheStats,
  loadFromStorage as loadShieldCacheFromStorage,
} from './score-cache';

// ── Feed observer ─────────────────────────────────────────────────────────

export { startFeedObserver, stopFeedObserver } from './feed-observer';
export type { FeedObserverOptions } from './feed-observer';

// ── Overlay renderer ──────────────────────────────────────────────────────

export {
  applyDecision,
  applyProfileBanner,
  removeAllOverlays,
  removeProfileBanner,
  severityOrder,
} from './overlay-renderer';

// ── Score sync ────────────────────────────────────────────────────────────

export { startShieldScoreSync, forceShieldScoreSync } from './score-sync';
export type { WsClient, ConfigManagerLike } from './score-sync';

// ── Audit ─────────────────────────────────────────────────────────────────

export {
  FILTER_AUDIT_SCHEMA_SQL,
  initFilterAuditTable,
  insertAuditEvents,
  getAuditStats,
  getAuditEvents,
  getUnsentAuditEvents,
  pruneOldAuditEvents,
} from './audit';
export type { AuditEvent, AuditStats } from './audit';

// ── Handlers ─────────────────────────────────────────────────────────────

export { shieldHandlers } from './handlers';

// ── Feed filter (content-script side) ─────────────────────────────────────

export type { FilterRule, FilterAction, FilterResult, ObservationFields } from './feed-filter';
export {
  initFilterRules,
  getFilterRules,
  evaluateRules,
  evaluateRulesDetailed,
} from './feed-filter';

// ── Feed overlay UI (content-script side) ─────────────────────────────────

export type { CoordinationAlert, OverlayData } from './feed-overlay';
export { FeedOverlayUI } from './feed-overlay';

// ── Shield overlay init (content-script side) ─────────────────────────────

export { initShieldOverlay } from './init';
