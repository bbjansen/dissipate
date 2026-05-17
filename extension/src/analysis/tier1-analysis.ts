import type { LocalObservationRepo } from '../repositories/local-observation.repo';
import type { StoredObservation } from '../shared/types/observation.types';

export interface CoActionResult {
  isCoAction: boolean;
  authorCount: number;
  coordinated_post_hashes: string[];
  text_hash: string;
  window_ms: number;
}

/**
 * Tier 1 temporal co-action detection.
 *
 * A co-action signal is raised when 3 or more distinct pseudonymized authors
 * have posted content sharing the same text_hash within the given window.
 *
 * All inputs are HMAC pseudonyms — no raw text or handles are present here.
 * The 30-second default window matches the spec's "count same post_hash within 30s" requirement.
 */
export async function detectTemporalCoAction(
  obsRepo: LocalObservationRepo,
  textHash: string,
  windowMs: number,
): Promise<CoActionResult> {
  const CO_ACTION_THRESHOLD = 3;

  const observations: StoredObservation[] = await obsRepo.findInWindow(textHash, windowMs);
  const uniqueAuthors = new Set(observations.map(o => o.author_id_hash));

  return {
    isCoAction: uniqueAuthors.size >= CO_ACTION_THRESHOLD,
    authorCount: uniqueAuthors.size,
    coordinated_post_hashes: observations.map(o => o.post_id_hash),
    text_hash: textHash,
    window_ms: windowMs,
  };
}
