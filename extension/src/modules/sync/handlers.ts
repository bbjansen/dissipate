/**
 * Sync module handlers — registered with the messaging router.
 *
 * Message types:
 *  ENQUEUE_UPLOAD   — add a batch to the persistent upload queue
 *  FORCE_FLUSH      — drain the queue immediately (called after login / network recovery)
 *  GET_SYNC_STATUS  — return current WsClient state + queue depth
 */

import { defineHandlers } from '../../messaging/handler-registry';

import { uploadJob } from './api-client';
import type { SyncStatus } from './types';
import * as uploadQueue from './upload-queue';
import { wsClient } from './ws-client';

export const syncHandlers = defineHandlers({
  /**
   * ENQUEUE_UPLOAD
   * payload: { batch: Record<string, unknown>[]; tier?: number }
   * Enqueues the batch for upload; attempts immediate delivery via api-client.
   * On failure, the job stays in the queue for later retry by FORCE_FLUSH.
   */
  ENQUEUE_UPLOAD: async (msg) => {
    const payload = msg.payload as { batch?: Record<string, unknown>[]; tier?: number } | null;
    const batch = Array.isArray(payload?.batch) ? payload.batch : [];

    const job = {
      batch,
      enqueuedAt: new Date().toISOString(),
      attempts: 0,
    };

    // Attempt immediate upload; enqueue for retry only on TRANSIENT failure.
    // Permanent failures (4xx) are dropped — retrying can't fix them.
    const result = await uploadJob(job);
    const queue = !result.ok && !result.permanent;
    if (queue) {
      await uploadQueue.enqueue(job);
    }
    return { queued: queue, error: result.error ?? null };
  },

  /**
   * FORCE_FLUSH
   * payload: null | undefined
   * Drains the persistent upload queue using the api-client consumer.
   * Returns { flushed: number } — count of successfully uploaded jobs.
   */
  FORCE_FLUSH: async () => {
    const flushed = await uploadQueue.drain(uploadJob);
    return { flushed };
  },

  /**
   * GET_SYNC_STATUS
   * payload: null | undefined
   * Returns a SyncStatus snapshot.
   */
  GET_SYNC_STATUS: async (): Promise<SyncStatus> => {
    const queueDepth = await uploadQueue.size();
    return {
      wsState: wsClient.state,
      queueDepth,
      lastUploadAt: null, // populated by service-worker when it records sync timestamps
      lastUploadError: null, // populated by service-worker
    };
  },
});
