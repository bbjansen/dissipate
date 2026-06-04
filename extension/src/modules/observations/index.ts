/**
 * Public API for the observations module.
 *
 * Consumers of this module should import exclusively from this file.
 * Internal files within modules/observations/ are private implementation
 * details and subject to change without notice.
 */

// Types
export type {
  RawObservation,
  StoredObservation,
  StoredAccount,
  ObservationType,
  ObservationDelta,
} from './types';

// Collector (content-script side)
export { ObservationCollector } from './collector';
export type { CollectorConfig } from './collector';

// Hasher
export { pseudonymize, hashId, hashText } from './hasher';

// Differential privacy
export { applyEngagementNoise } from './dp-noise';

// Repositories
export { ObservationRepo } from './observation.repo';
export { AccountRepo } from './account.repo';

// Upload bridge (sends ENQUEUE_UPLOAD via chrome.runtime.sendMessage)
export { enqueueUpload } from './upload';
export type { EnqueueUploadMessage } from './upload';

// Handlers
export { createObservationHandlers } from './handlers';
export type { ObservationHandlerDeps } from './handlers';
