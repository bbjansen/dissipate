/**
 * modules/sync — public API
 *
 * Exports:
 *  wsClient      — singleton WebSocket transport (wire it up in entry/service-worker.ts)
 *  syncHandlers  — handler map for registration with the messaging router
 *  Types         — WsMessage, WsOutbound, UploadJob, JobResult, SyncStatus, WsConnectionState
 *
 * This file is the ONLY entry point for other modules / entry points.
 * Do not import internal files of modules/sync directly from outside this directory.
 */

export { wsClient, WsClient } from './ws-client';
export type { MessageCallback, WsClientOptions } from './ws-client';

export { syncHandlers } from './handlers';

export type {
  WsMessage,
  WsOutbound,
  UploadJob,
  JobResult,
  SyncStatus,
  WsConnectionState,
} from './types';

// Expose upload-queue helpers so entry-points can drain on startup if needed
export {
  enqueue as enqueueUploadJob,
  drain as drainUploadQueue,
  size as uploadQueueSize,
  peek as peekUploadQueue,
  clear as clearUploadQueue,
} from './upload-queue';

// Expose uploadJob for direct use by service-worker teardown / retry hooks
export { uploadJob } from './api-client';
export type { ScoreEntry } from './api-client';
