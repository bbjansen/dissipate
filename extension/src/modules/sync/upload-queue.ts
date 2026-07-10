/**
 * UploadQueue — persistent job queue backed by the upload-queue KV namespace.
 *
 * KV schema (from storage/kv/namespaces/upload-queue.kv.ts):
 *   UploadQueue = Record<string, unknown>[][]
 *   Each outer element is one "batch" — an array of pseudonymized observation records.
 *
 * UploadJob wraps a batch with metadata (enqueuedAt, attempts).
 * To store jobs, the envelope is serialised into the inner array's first slot
 * alongside the batch. On read, UploadJob is reconstructed from that slot.
 *
 * Responsibilities:
 *  - enqueue(job)  — append to tail; drop oldest when cap is exceeded
 *  - drain(consumer) — call consumer per job; remove successes, keep failures
 *  - size()        — current queue depth
 *  - peek()        — inspect head without mutating
 *  - clear()       — wipe the queue
 */

import { uploadQueueStore } from '../../storage/kv/namespaces/upload-queue.kv';

import type { UploadJob, JobResult } from './types';

const MAX_DEPTH = 50;
const LOG_PREFIX = '[sync/UploadQueue]';

/** Consumer function passed to drain(). Returns ok:true on success. */
export type JobConsumer = (job: UploadJob) => Promise<JobResult>;

// ─── Internal serialisation ──────────────────────────────────────────────────

/**
 * Serialise a job into the KV format: an inner array where the first element
 * is the metadata envelope and subsequent elements are the observation records.
 */
function serialise(job: UploadJob): Record<string, unknown>[] {
  const envelope: Record<string, unknown> = {
    __meta: true,
    enqueuedAt: job.enqueuedAt,
    attempts: job.attempts,
  };
  return [envelope, ...job.batch];
}

/**
 * Deserialise one inner array back into an UploadJob.
 * Handles both the new envelope format and the legacy bare-batch format.
 */
function deserialise(inner: Record<string, unknown>[]): UploadJob {
  if (inner.length > 0 && inner[0]?.['__meta'] === true) {
    const meta = inner[0];
    return {
      batch: inner.slice(1),
      enqueuedAt:
        typeof meta['enqueuedAt'] === 'string' ? meta['enqueuedAt'] : new Date().toISOString(),
      attempts: typeof meta['attempts'] === 'number' ? meta['attempts'] : 0,
    };
  }
  // Legacy: raw observation array with no metadata envelope
  return {
    batch: inner,
    enqueuedAt: new Date().toISOString(),
    attempts: 0,
  };
}

// ─── Public API ─────────────────────────────────────────────────────────────

/**
 * Append a job to the tail of the persistent queue.
 * If the queue exceeds MAX_DEPTH, the oldest entry is removed first.
 */
export async function enqueue(job: UploadJob): Promise<void> {
  const existing = (await uploadQueueStore.get()) ?? [];
  existing.push(serialise(job));
  while (existing.length > MAX_DEPTH) existing.shift();
  await uploadQueueStore.set(existing);
  console.log(LOG_PREFIX, `Enqueued job, queue depth: ${existing.length}`);
}

/**
 * Process all queued jobs using the provided consumer.
 * Successfully consumed jobs are removed; failed jobs remain for later retry.
 * Returns the number of jobs that were successfully processed.
 */
export async function drain(consumer: JobConsumer): Promise<number> {
  const existing = (await uploadQueueStore.get()) ?? [];
  if (existing.length === 0) return 0;

  console.log(LOG_PREFIX, `Draining ${existing.length} queued job(s)`);

  const remaining: Record<string, unknown>[][] = [];
  let processed = 0;

  for (const raw of existing) {
    const job = deserialise(raw);
    const bumped: UploadJob = { ...job, attempts: job.attempts + 1 };
    try {
      const result = await consumer(bumped);
      if (result.ok) {
        processed++;
      } else if (result.permanent) {
        // Unfixable (e.g. 400/401) — drop rather than retry forever.
        console.error(LOG_PREFIX, `Job dropped (permanent):`, result.error);
      } else {
        console.warn(LOG_PREFIX, `Job failed (attempt ${bumped.attempts}):`, result.error);
        remaining.push(serialise(bumped));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(LOG_PREFIX, `Job threw (attempt ${bumped.attempts}):`, msg);
      remaining.push(serialise(bumped));
    }
  }

  await uploadQueueStore.set(remaining);
  console.log(LOG_PREFIX, `Drained ${processed} job(s), ${remaining.length} remaining`);
  return processed;
}

/** Return the number of jobs currently in the queue. */
export async function size(): Promise<number> {
  const existing = (await uploadQueueStore.get()) ?? [];
  return existing.length;
}

/** Return the first job in the queue without removing it, or null if empty. */
export async function peek(): Promise<UploadJob | null> {
  const existing = (await uploadQueueStore.get()) ?? [];
  if (existing.length === 0) return null;
  return deserialise(existing[0]!);
}

/** Remove all jobs from the queue. */
export async function clear(): Promise<void> {
  await uploadQueueStore.remove();
  console.log(LOG_PREFIX, 'Queue cleared');
}
