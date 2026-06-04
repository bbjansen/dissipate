import { z } from 'zod';

import { localKv } from '../local-area';

// ─── Shield score sync timestamp ──────────────────────────────────────────────
// Records the ISO 8601 timestamp of the last successful account-score sync.
// Null means no sync has occurred yet (defaults to epoch on first read in the
// legacy code).
// Readers: shield-score-sync.ts (syncAccountScores)
// Writers: shield-score-sync.ts (syncAccountScores)

const NullableTimestampSchema = z.union([z.string().datetime(), z.null()]);
export type NullableTimestamp = z.infer<typeof NullableTimestampSchema>;
export const shieldScoreSyncTimestampStore = localKv<NullableTimestamp>(
  'sync:shield-score-last-sync',
  NullableTimestampSchema,
);

// ─── Audit sync timestamp ─────────────────────────────────────────────────────
// ISO 8601 timestamp of the last successfully uploaded audit event (its
// `created_at` field). Used to avoid re-sending already-uploaded events.
// Readers: service-worker.ts (syncAuditEvents)
// Writers: service-worker.ts (syncAuditEvents)

const TimestampSchema = z.string().datetime();
export type Timestamp = z.infer<typeof TimestampSchema>;
export const auditSyncTimestampStore = localKv<Timestamp>(
  'sync:audit-last-sync',
  TimestampSchema,
);

// ─── Last upload success time ─────────────────────────────────────────────────
// ISO 8601 string written after a successful Tier 2 observation upload.
// Displayed in the popup stats view.
// Readers: message-router.ts (GET_STATS)
// Writers: observation-handler.ts (handleObservationBatch — upload success path)

const LastSyncTimeSchema = z.union([z.string().datetime(), z.null()]);
export type LastSyncTime = z.infer<typeof LastSyncTimeSchema>;
export const lastSyncTimeStore = localKv<LastSyncTime>(
  'sync:last-upload-time',
  LastSyncTimeSchema,
);

// ─── Pending sync count ───────────────────────────────────────────────────────
// Count of observations queued but not yet confirmed uploaded.
// Readers: message-router.ts (GET_STATS)
// Writers: observation-handler.ts (handleObservationBatch — upload failure/success)

const PendingSyncSchema = z.number().int().min(0);
export type PendingSync = z.infer<typeof PendingSyncSchema>;
export const pendingSyncStore = localKv<PendingSync>(
  'sync:pending-count',
  PendingSyncSchema,
);

// ─── Last upload error ────────────────────────────────────────────────────────
// Human-readable error string from the most recent failed upload attempt.
// Format: "<ISO timestamp> -- <error message>"
// Readers: message-router.ts (GET_STATS — debug only)
// Writers: observation-handler.ts (handleObservationBatch — upload failure path)

const LastUploadErrorSchema = z.union([z.string(), z.null()]);
export type LastUploadError = z.infer<typeof LastUploadErrorSchema>;
export const lastUploadErrorStore = localKv<LastUploadError>(
  'sync:last-upload-error',
  LastUploadErrorSchema,
);
