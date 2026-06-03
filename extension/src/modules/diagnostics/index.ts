/**
 * modules/diagnostics — public API
 *
 * Exports:
 *
 *   Types
 *     DebugStats    — point-in-time snapshot of extension internals.
 *     AuditEvent    — a single filter-audit log record.
 *     BadgeState    — value object describing the action-badge display.
 *
 *   Badge
 *     buildBadgeState   — derive BadgeState from a raw alert count.
 *     formatBadgeText   — format the visible text label for a count.
 *     applyBadgeState   — apply a BadgeState to chrome.action.
 *     updateBadge       — one-shot convenience wrapper.
 *
 *   Stats collector
 *     StatsDeps         — dependency interface for injecting DB/config queries.
 *     collectDebugStats — gather a DebugStats snapshot via injected deps.
 *     readStorageBytes  — chrome.storage.local helper for the composition root.
 *     readLastUploadError — chrome.storage.local helper for the composition root.
 *
 *   Handle resolver
 *     initHandleResolver   — load hash-to-handle map from persistent storage.
 *     registerMapping      — add / update a hash → screen-name entry.
 *     resolveHandle        — look up one hash.
 *     resolveHandlesBulk   — look up multiple hashes.
 *     persistMappings      — flush dirty entries to chrome.storage.local.
 *     getResolverStats     — diagnostic counters (count / loaded / dirty).
 *
 *   Handlers
 *     diagnosticsHandlers  — handler map for GET_DEBUG_STATS, GET_AUDIT_LOG,
 *                            RESOLVE_HANDLE, RESOLVE_HANDLES_BULK, UPDATE_BADGE.
 *     defineHandlers       — lightweight shim (will be replaced by the shared
 *                            messaging/handler-registry in Phase 6).
 *
 *   Audit log
 *     AuditEvent (re-export) — see audit-log.ts for the architecture decision.
 */

// Types
export type { DebugStats, AuditEvent, BadgeState } from './types';

// Badge
export {
  buildBadgeState,
  formatBadgeText,
  applyBadgeState,
  updateBadge,
} from './badge';

// Stats collector
export type { StatsDeps } from './stats-collector';
export {
  collectDebugStats,
  readStorageBytes,
  readLastUploadError,
} from './stats-collector';

// Handle resolver
export {
  initHandleResolver,
  registerMapping,
  resolveHandle,
  resolveHandlesBulk,
  persistMappings,
  getResolverStats,
} from './handle-resolver';

// Handlers
export type { HandlerResult, HandlerMap } from './handlers';
export {
  defineHandlers,
  diagnosticsHandlers,
  handleGetDebugStats,
  handleGetAuditLog,
  handleResolveHandle,
  handleResolveHandlesBulk,
  handleUpdateBadge,
} from './handlers';

// Audit log (type passthrough; implementation lives in shield domain)
export type { AuditEvent as AuditLogEvent } from './audit-log';

// Interaction reporter (content-script side)
export { initInteractionReporter, destroyInteractionReporter } from './interaction-reporter';
