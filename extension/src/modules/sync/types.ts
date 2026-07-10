/**
 * Sync module — shared types.
 *
 * WsMessage: wire-level WebSocket envelope from the gateway.
 * UploadJob: a single unit of work enqueued by the observations module.
 * JobResult: result of processing an UploadJob.
 * SyncStatus: live status snapshot reported by GET_SYNC_STATUS.
 */

// ─── WebSocket ────────────────────────────────────────────────────────────────

/** Wire-level message that can arrive over the WebSocket gateway. */
export interface WsMessage {
  type: string;
  [key: string]: unknown;
}

/** Direction an outgoing message travels: client → gateway. */
export interface WsOutbound {
  type: string;
  [key: string]: unknown;
}

// ─── Upload queue ─────────────────────────────────────────────────────────────

/**
 * A single batch upload job.
 * Each job holds one batch of pseudonymized observations destined for the backend.
 * The shape is kept loose (Record<string, unknown>[]) so the queue layer is
 * independent of the exact observation schema, which is owned by the
 * observations module.
 */
export interface UploadJob {
  /** Opaque batch — array of pseudonymized observation records. */
  batch: Record<string, unknown>[];
  /** ISO-8601 timestamp when the job was enqueued. */
  enqueuedAt: string;
  /** Number of delivery attempts made so far. */
  attempts: number;
}

/** Outcome of a single drain call for one UploadJob. */
export interface JobResult {
  ok: boolean;
  error?: string;
  /** True when the failure is permanent (4xx other than 429) — the queue must
   *  DROP the job rather than retry it forever. Absent/false = transient. */
  permanent?: boolean;
}

// ─── Sync status ──────────────────────────────────────────────────────────────

/** Connection states reported by WsClient. */
export type WsConnectionState =
  | 'connected'
  | 'connecting'
  | 'reconnecting'
  | 'disconnected'
  | 'disabled';

/** Snapshot of the sync module's current operational state. */
export interface SyncStatus {
  /** Current WebSocket connection state. */
  wsState: WsConnectionState;
  /** Number of jobs currently in the persistent upload queue. */
  queueDepth: number;
  /** ISO-8601 timestamp of the most recent successful upload, or null. */
  lastUploadAt: string | null;
  /** Error message from the most recent failed upload, or null. */
  lastUploadError: string | null;
}
