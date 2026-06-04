/**
 * ApiClient — REST upload and score-fetch calls to the Dissipate backend.
 *
 * Auth and configuration are obtained via chrome.runtime.sendMessage({ type: 'GET_CONFIG' })
 * rather than direct imports from modules/config — this respects the no-cross-module-import
 * rule defined in the spec §5.2.
 *
 * Retry policy:
 *  - 401 / 403: no retry — token is invalid or missing; bubble the error.
 *  - Network errors and 5xx: caller is responsible for retry via upload-queue.
 */

import type { UploadJob, JobResult } from './types';

const LOG_PREFIX = '[sync/ApiClient]';
const EXTENSION_VERSION = '0.1.0';

// ─── Config resolution ───────────────────────────────────────────────────────

interface ConfigSnapshot {
  apiBaseUrl: string;
  collectorHash: string | null;
  tier: 1 | 2 | 3;
}

/**
 * Fetch config from the service-worker via GET_CONFIG message.
 * Falls back to a safe default (tier 1, no hash) on any error so the caller
 * can decide whether to skip the upload.
 */
async function getConfig(): Promise<ConfigSnapshot> {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_CONFIG', payload: null }) as unknown;
    if (
      response &&
      typeof response === 'object' &&
      'apiBaseUrl' in response
    ) {
      const r = response as Record<string, unknown>;
      return {
        apiBaseUrl: typeof r['apiBaseUrl'] === 'string' ? r['apiBaseUrl'] : '',
        collectorHash: typeof r['collectorHash'] === 'string' ? r['collectorHash'] : null,
        tier: (r['tier'] === 2 || r['tier'] === 3) ? r['tier'] : 1,
      };
    }
  } catch (err) {
    console.warn(LOG_PREFIX, 'GET_CONFIG failed:', err);
  }
  return { apiBaseUrl: '', collectorHash: null, tier: 1 };
}

// ─── Upload ──────────────────────────────────────────────────────────────────

/**
 * Upload a single job's batch to the backend observation ingestion endpoint.
 * Returns a JobResult: ok:true on 2xx, ok:false with error on failure.
 *
 * Throws for network-level errors so the caller can distinguish from an
 * application-level failure.
 */
export async function uploadJob(job: UploadJob): Promise<JobResult> {
  const config = await getConfig();

  if (!config.apiBaseUrl) {
    return { ok: false, error: 'API base URL not configured' };
  }
  if (!config.collectorHash) {
    return { ok: false, error: 'Collector hash not configured — tier 1 only' };
  }
  if (config.tier < 2) {
    return { ok: false, error: `Tier ${config.tier} — uploads require tier 2+` };
  }

  const url = `${config.apiBaseUrl}/v1/observations/batch`;
  let response: Response;

  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': config.collectorHash,
      },
      body: JSON.stringify({
        observations: job.batch,
        extension_version: EXTENSION_VERSION,
        tier: config.tier,
      }),
    });
  } catch (err) {
    // Network-level error — let the caller (drain) handle retry via the queue
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(LOG_PREFIX, 'Network error during upload:', msg);
    return { ok: false, error: `Network error: ${msg}` };
  }

  if (response.ok) {
    console.log(LOG_PREFIX, `Uploaded ${job.batch.length} observations (${response.status})`);
    return { ok: true };
  }

  // 401/403 — auth issue; do not retry
  if (response.status === 401 || response.status === 403) {
    const text = await response.text().catch(() => '');
    const msg = `Auth error ${response.status}: ${text}`;
    console.error(LOG_PREFIX, msg);
    return { ok: false, error: msg };
  }

  // Other non-2xx — transient server error; queue will retry
  const text = await response.text().catch(() => '');
  const msg = `API ${response.status}: ${text}`;
  console.warn(LOG_PREFIX, msg);
  return { ok: false, error: msg };
}

// ─── Score fetch ─────────────────────────────────────────────────────────────

export interface ScoreEntry {
  automation_score: number;
  coordination_score: number;
  flagged: boolean;
  severity: 'critical' | 'high' | 'medium' | 'low' | null;
}

/**
 * Fetch shield scores for a set of handles.
 * Returns a map of handle → ScoreEntry, or null on error.
 */
export async function fetchScores(
  handles: string[],
): Promise<Map<string, ScoreEntry> | null> {
  const config = await getConfig();
  if (!config.apiBaseUrl || !config.collectorHash || config.tier < 2) {
    return null;
  }

  try {
    const response = await fetch(`${config.apiBaseUrl}/v1/shield/scores/bulk`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': config.collectorHash,
      },
      body: JSON.stringify({ handles }),
    });

    if (!response.ok) {
      console.warn(LOG_PREFIX, `Score fetch failed: ${response.status}`);
      return null;
    }

    const data = await response.json() as { scores?: Record<string, ScoreEntry> };
    const map = new Map<string, ScoreEntry>();
    for (const [handle, entry] of Object.entries(data.scores ?? {})) {
      map.set(handle, entry);
    }
    return map;
  } catch (err) {
    console.warn(LOG_PREFIX, 'Score fetch error:', err);
    return null;
  }
}
