/**
 * ApiClient — REST upload and score-fetch calls to the Dissipate backend.
 *
 * Auth and configuration are read directly from the typed KV namespaces
 * (storage layer). This respects the no-cross-module-import boundary rule
 * (sync → storage is permitted) while avoiding a `chrome.runtime.sendMessage`
 * round-trip to the service worker: a service worker does not receive its own
 * runtime messages, so the previous GET_CONFIG self-message never resolved and
 * every upload fell back to the tier-1 default. Reading the stores directly is
 * both correct and cheaper.
 *
 * Retry policy:
 *  - 401 / 403: no retry — token is invalid or missing; bubble the error.
 *  - Network errors and 5xx: caller is responsible for retry via upload-queue.
 */

import type { StoredObservation } from '../../shared/types/observation.types';
import { apiBaseUrlStore, collectorHashStore } from '../../storage/kv/namespaces/auth-keys.kv';
import { tierStore } from '../../storage/kv/namespaces/tier-state.kv';

import type { UploadJob, JobResult } from './types';

/**
 * Privacy projection: build the wire item from the ingest-DTO fields ONLY.
 * The local-only fields (media_urls, location, bot_score, session_id) never
 * leave the device — they have no DTO home and raw location/media must not be
 * uploaded. This is the device→server privacy boundary, not a convenience map.
 */
function toWireItem(o: StoredObservation): Record<string, unknown> {
  return {
    platform: o.platform,
    platform_post_id: o.platform_post_id,
    platform_author_id: o.platform_author_id,
    observed_at: o.observed_at,
    obs_type: o.obs_type,
    text_hash: o.text_hash,
    text_length: o.text_length,
    text_excerpt: o.text_excerpt,
    language: o.language,
    dp_epsilon: o.dp_epsilon,
    likes: o.likes,
    reposts: o.reposts,
    replies: o.replies,
    quotes: o.quotes,
    views: o.views,
    bookmarks: o.bookmarks,
    has_url: o.has_url,
    has_media: o.has_media,
    media_count: o.media_count,
    hashtags: o.hashtags,
    urls: o.urls,
    cascade_depth: o.cascade_depth,
    reply_to_id: o.reply_to_id,
    repost_of_id: o.repost_of_id,
    conversation_id: o.conversation_id,
    source_app: o.source_app,
    possibly_sensitive: o.possibly_sensitive,
    media_keys: o.media_keys,
    account_creation_date: o.account_creation_date,
    followers: o.followers,
    following: o.following,
  };
}

const LOG_PREFIX = '[sync/ApiClient]';
const EXTENSION_VERSION = '0.1.0';

// ─── Config resolution ───────────────────────────────────────────────────────

interface ConfigSnapshot {
  apiBaseUrl: string;
  collectorHash: string | null;
  tier: 1 | 2 | 3;
}

/**
 * Read config from the typed KV stores. Falls back to a safe default
 * (empty base URL, no hash, tier 1) on any error so the caller can decide
 * whether to skip the upload.
 */
async function getConfig(): Promise<ConfigSnapshot> {
  try {
    const [apiBaseUrl, collectorHash, tier] = await Promise.all([
      apiBaseUrlStore.get(),
      collectorHashStore.get(),
      tierStore.get(),
    ]);
    return {
      apiBaseUrl: apiBaseUrl ?? '',
      collectorHash: collectorHash ?? null,
      tier: tier === 2 || tier === 3 ? tier : 1,
    };
  } catch (err) {
    console.warn(LOG_PREFIX, 'config read failed:', err);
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
        observations: job.batch.map((o) => toWireItem(o as unknown as StoredObservation)),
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

  // 401/403 — auth issue; permanent (retrying won't fix an invalid key)
  if (response.status === 401 || response.status === 403) {
    const text = await response.text().catch(() => '');
    const msg = `Auth error ${response.status}: ${text}`;
    console.error(LOG_PREFIX, msg);
    return { ok: false, error: msg, permanent: true };
  }

  // 4xx other than 429 (e.g. 400 malformed / whitelist) — PERMANENT. Retrying
  // an unfixable payload forever is worse than dropping it; surface and drop.
  if (response.status >= 400 && response.status < 500 && response.status !== 429) {
    const text = await response.text().catch(() => '');
    const msg = `Permanent API error ${response.status}: ${text}`;
    console.error(LOG_PREFIX, msg);
    return { ok: false, error: msg, permanent: true };
  }

  // 429 rate-limit / 5xx / anything else — transient; queue will retry.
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
export async function fetchScores(handles: string[]): Promise<Map<string, ScoreEntry> | null> {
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

    const data = (await response.json()) as { scores?: Record<string, ScoreEntry> };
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
