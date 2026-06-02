import { z } from 'zod';

import { localKv } from '../local-area';

// ─── Upload queue ─────────────────────────────────────────────────────────────
// Persists failed observation upload batches so they can be retried on the next
// service-worker boot or when the network recovers.
//
// Each element is a batch (array of pseudonymized observations). The queue is
// capped at 50 batches (~5000 observations) — oldest are dropped first.
//
// The StoredObservation schema is intentionally loose here (z.record(z.unknown()))
// because this namespace's role is persistence, not validation. The observation
// schema is enforced upstream at collection time; re-validating on queue read
// adds risk of silent data loss if the schema evolves. On Phase 5 migration the
// observation type can be tightened to the actual schema.
//
// Readers: observation-handler.ts (enqueueFailedBatch, drainUploadQueue)
// Writers: observation-handler.ts (enqueueFailedBatch, drainUploadQueue)

const StoredObservationSchema = z.record(z.unknown());
const UploadQueueSchema = z.array(z.array(StoredObservationSchema));
export type UploadQueue = z.infer<typeof UploadQueueSchema>;
export const uploadQueueStore = localKv<UploadQueue>(
  'sync:upload-queue',
  UploadQueueSchema,
);
