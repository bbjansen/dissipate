/// <reference types="chrome"/>

/**
 * Diagnostics message handlers.
 *
 * Each handler is a pure async function that receives a typed payload and
 * returns an object with `{ data }` on success or `{ error }` on failure.
 *
 * Note on handler-registry coupling:
 *   The spec instructs importing `defineHandlers` from
 *   `../../messaging/handler-registry`. That shared registry does not yet
 *   exist in the codebase (it will be scaffolded in Phase 6 when the
 *   composition root wires up all modules). To avoid a dangling import, this
 *   file provides its own lightweight `defineHandlers` shim that has the same
 *   call signature as the planned registry helper. When the shared registry
 *   lands, the import at the top of this file is the only line that needs to
 *   change.
 */

import type { DebugStats, AuditEvent, BadgeState } from './types';
import type { StatsDeps } from './stats-collector';
import { collectDebugStats } from './stats-collector';
import { resolveHandle, resolveHandlesBulk } from './handle-resolver';
import { buildBadgeState, applyBadgeState } from './badge';

// ---------------------------------------------------------------------------
// Lightweight defineHandlers shim
// (Replace this import with `../../messaging/handler-registry` in Phase 6)
// ---------------------------------------------------------------------------

/** Generic shape of a single message handler. */
type Handler<TPayload = unknown, TResult = unknown> = (
  payload: TPayload,
) => Promise<HandlerResult<TResult>>;

/** Result shape returned by every handler. */
export interface HandlerResult<T = unknown> {
  data?: T;
  error?: string;
}

/** Map of message-type strings to their handler functions. */
export type HandlerMap = Record<string, Handler>;

/**
 * Identity helper — groups handler definitions under a typed map.
 * Mirrors the planned `defineHandlers()` API from messaging/handler-registry.
 */
export function defineHandlers<M extends HandlerMap>(map: M): M {
  return map;
}

// ---------------------------------------------------------------------------
// Payload types (inferred from message-router.ts usage patterns)
// ---------------------------------------------------------------------------

interface GetDebugStatsPayload {
  deps: StatsDeps;
}

interface GetAuditLogPayload {
  /** ISO-8601 timestamp; events created after this instant are returned. */
  since: string;
  limit?: number;
  /** Injected query function so the handler stays testable without SQLite. */
  queryAuditEvents: (since: string, limit: number) => Promise<AuditEvent[]>;
}

interface ResolveHandlePayload {
  hashedId: string;
}

interface ResolveHandlesBulkPayload {
  hashedIds: string[];
}

interface UpdateBadgePayload {
  count: number;
}

// ---------------------------------------------------------------------------
// Handler definitions
// ---------------------------------------------------------------------------

/**
 * GET_DEBUG_STATS — Collect a DebugStats snapshot.
 *
 * The caller must supply the StatsDeps implementation so that the handler
 * remains free of direct SQLite or ConfigManager imports.
 */
async function handleGetDebugStats(
  payload: GetDebugStatsPayload,
): Promise<HandlerResult<DebugStats>> {
  try {
    const stats = await collectDebugStats(payload.deps);
    return { data: stats };
  } catch (err) {
    return { error: String(err) };
  }
}

/**
 * GET_AUDIT_LOG — Return recent audit events.
 *
 * The caller injects `queryAuditEvents` so the handler does not depend on
 * SQLite directly.
 */
async function handleGetAuditLog(
  payload: GetAuditLogPayload,
): Promise<HandlerResult<AuditEvent[]>> {
  try {
    const limit = payload.limit ?? 100;
    const events = await payload.queryAuditEvents(payload.since, limit);
    return { data: events };
  } catch (err) {
    return { error: String(err) };
  }
}

/**
 * RESOLVE_HANDLE — Look up a single hashed author ID.
 */
async function handleResolveHandle(
  payload: ResolveHandlePayload,
): Promise<HandlerResult<string | null>> {
  const handle = resolveHandle(payload.hashedId);
  return { data: handle };
}

/**
 * RESOLVE_HANDLES_BULK — Look up multiple hashed author IDs in one call.
 */
async function handleResolveHandlesBulk(
  payload: ResolveHandlesBulkPayload,
): Promise<HandlerResult<Record<string, string>>> {
  const resultMap = resolveHandlesBulk(payload.hashedIds);
  const data = Object.fromEntries(resultMap);
  return { data };
}

/**
 * UPDATE_BADGE — Apply a badge update based on a raw alert count.
 */
async function handleUpdateBadge(
  payload: UpdateBadgePayload,
): Promise<HandlerResult<BadgeState>> {
  const state = buildBadgeState(payload.count);
  applyBadgeState(state);
  return { data: state };
}

// ---------------------------------------------------------------------------
// Exported handler map
// ---------------------------------------------------------------------------

/**
 * Diagnostics handler map.
 *
 * Keys correspond to the message types that will be registered in the
 * composition root's handler registry in Phase 6.
 */
export const diagnosticsHandlers = defineHandlers({
  GET_DEBUG_STATS: handleGetDebugStats as Handler,
  GET_AUDIT_LOG: handleGetAuditLog as Handler,
  RESOLVE_HANDLE: handleResolveHandle as Handler,
  RESOLVE_HANDLES_BULK: handleResolveHandlesBulk as Handler,
  UPDATE_BADGE: handleUpdateBadge as Handler,
});

// Re-export individual handlers for direct testing without going through the map
export {
  handleGetDebugStats,
  handleGetAuditLog,
  handleResolveHandle,
  handleResolveHandlesBulk,
  handleUpdateBadge,
};
