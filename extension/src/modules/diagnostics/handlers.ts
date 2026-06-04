/// <reference types="chrome"/>

/**
 * Diagnostics message handlers.
 *
 * Each handler is a pure async function that receives a typed payload and
 * returns an object with `{ data }` on success or `{ error }` on failure.
 *
 * Individual handler functions accept the payload directly (for testability),
 * while the exported `diagnosticsHandlers` map uses type-cast wrappers so the
 * router can call them with the full MessageEnvelope `(msg, ctx)` signature
 * from messaging/handler-registry.
 */

import { defineHandlers, type HandlerMap } from '../../messaging/handler-registry';

import { buildBadgeState, applyBadgeState } from './badge';
import { resolveHandle, resolveHandlesBulk } from './handle-resolver';
import type { StatsDeps } from './stats-collector';
import { collectDebugStats } from './stats-collector';
import type { DebugStats, AuditEvent, BadgeState } from './types';

// ---------------------------------------------------------------------------
// Result shape returned by every handler.
// ---------------------------------------------------------------------------

/** Result shape returned by every handler. */
export interface HandlerResult<T = unknown> {
  data?: T;
  error?: string;
}

export type { HandlerMap };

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
// Handler definitions (accept raw payload for direct testability)
// ---------------------------------------------------------------------------

/**
 * GET_DEBUG_STATS — Collect a DebugStats snapshot.
 *
 * The caller must supply the StatsDeps implementation so that the handler
 * remains free of direct SQLite or ConfigManager imports.
 */
export async function handleGetDebugStats(
  payload: GetDebugStatsPayload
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
export async function handleGetAuditLog(
  payload: GetAuditLogPayload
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
export async function handleResolveHandle(
  payload: ResolveHandlePayload
): Promise<HandlerResult<string | null>> {
  const handle = resolveHandle(payload.hashedId);
  return { data: handle };
}

/**
 * RESOLVE_HANDLES_BULK — Look up multiple hashed author IDs in one call.
 */
export async function handleResolveHandlesBulk(
  payload: ResolveHandlesBulkPayload
): Promise<HandlerResult<Record<string, string>>> {
  const resultMap = resolveHandlesBulk(payload.hashedIds);
  const data = Object.fromEntries(resultMap);
  return { data };
}

/**
 * UPDATE_BADGE — Apply a badge update based on a raw alert count.
 */
export async function handleUpdateBadge(
  payload: UpdateBadgePayload
): Promise<HandlerResult<BadgeState>> {
  const state = buildBadgeState(payload.count);
  applyBadgeState(state);
  return { data: state };
}

// ---------------------------------------------------------------------------
// Exported handler map — registered with the messaging router via defineHandlers
// ---------------------------------------------------------------------------

export const diagnosticsHandlers = defineHandlers({
  GET_DEBUG_STATS: async (msg) =>
    handleGetDebugStats((msg as { payload: GetDebugStatsPayload }).payload),
  GET_AUDIT_LOG: async (msg) => handleGetAuditLog((msg as { payload: GetAuditLogPayload }).payload),
  RESOLVE_HANDLE: async (msg) =>
    handleResolveHandle((msg as { payload: ResolveHandlePayload }).payload),
  RESOLVE_HANDLES_BULK: async (msg) =>
    handleResolveHandlesBulk((msg as { payload: ResolveHandlesBulkPayload }).payload),
  UPDATE_BADGE: async (msg) => handleUpdateBadge((msg as { payload: UpdateBadgePayload }).payload),
});
