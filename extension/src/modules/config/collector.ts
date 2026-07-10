/**
 * collector.ts — Collector identity (enrollment) for the config module.
 *
 * The extension authenticates its data-upload calls with an anonymous
 * collector key sent as the `X-API-Key` header. That key is obtained once, on
 * first run, by POSTing to the public enrollment endpoint:
 *
 *   POST {apiBaseUrl}/v1/collectors/enroll
 *   body: { extension_version, fingerprint? }
 *   → 200 { collector_key, collector_id, tier }
 *
 * The returned `collector_key` is persisted to `collectorHashStore` and used
 * verbatim as the `X-API-Key`. The returned `tier` seeds the local tier so the
 * dashboard/profile reflect the collector's server-side entitlement.
 *
 * Enrollment is idempotent: if a key is already stored we never re-enroll.
 * Network / server failures are non-fatal — the caller is expected to retry on
 * a later tick (the service worker retries via its keepalive alarm).
 */

import { collectorHashStore, collectorIdStore } from '../../storage/kv/namespaces/auth-keys.kv';

import { setTier } from './tier';
import { VALID_TIERS } from './types';
import type { Tier } from './types';

const LOG_PREFIX = '[Dissipate Enroll]';

export interface EnrollOptions {
  /** Resolved API origin, e.g. `http://localhost:8787` or `https://api.dissipate.app`. */
  apiBaseUrl: string;
  /** Extension version string sent to the server for compatibility bookkeeping. */
  extensionVersion: string;
  /** Optional opaque device fingerprint. Omitted from the request when absent. */
  fingerprint?: string;
}

export interface EnrollResult {
  /** True only when a fresh enrollment call succeeded on this invocation. */
  enrolled: boolean;
  /** The stored collector key (existing or freshly enrolled), or null if none. */
  collectorHash: string | null;
  /** The tier applied from the enrollment response, or null when unchanged. */
  tier: Tier | null;
}

interface EnrollResponseBody {
  collector_key?: unknown;
  collector_id?: unknown;
  tier?: unknown;
}

/** Returns the stored collector key, or null when the extension is not enrolled. */
export async function getCollectorHash(): Promise<string | null> {
  return collectorHashStore.get();
}

/** Returns the stored public collector id, or null when not enrolled. */
export async function getCollectorId(): Promise<string | null> {
  return collectorIdStore.get();
}

/** Clears the stored collector identity (key + id) so the next run re-enrolls.
 *  Used when the API base URL changes — a key minted against one API is not
 *  valid against another. */
export async function clearCollectorIdentity(): Promise<void> {
  await Promise.all([collectorHashStore.remove(), collectorIdStore.remove()]);
}

/**
 * Ensures the extension has a collector key, enrolling if necessary.
 *
 * - If a key is already stored, returns it without a network call.
 * - Otherwise POSTs to `/v1/collectors/enroll`, stores the returned
 *   `collector_key`, applies the returned `tier`, and returns them.
 * - On any failure (network, non-2xx, malformed body) returns
 *   `{ enrolled: false, collectorHash: null, tier: null }` so the caller can
 *   retry later. Never throws.
 */
export async function ensureCollectorEnrolled(opts: EnrollOptions): Promise<EnrollResult> {
  const existing = await collectorHashStore.get();
  if (existing) {
    return { enrolled: false, collectorHash: existing, tier: null };
  }

  const base = opts.apiBaseUrl.replace(/\/+$/u, '');
  const url = `${base}/v1/collectors/enroll`;

  const body: Record<string, string> = { extension_version: opts.extensionVersion };
  if (opts.fingerprint) body.fingerprint = opts.fingerprint;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.warn(LOG_PREFIX, 'network error during enrollment:', err);
    return { enrolled: false, collectorHash: null, tier: null };
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    console.warn(LOG_PREFIX, `enrollment failed: ${response.status} ${text}`);
    return { enrolled: false, collectorHash: null, tier: null };
  }

  let data: EnrollResponseBody;
  try {
    data = (await response.json()) as EnrollResponseBody;
  } catch (err) {
    console.warn(LOG_PREFIX, 'enrollment response was not JSON:', err);
    return { enrolled: false, collectorHash: null, tier: null };
  }

  if (typeof data.collector_key !== 'string' || data.collector_key.length === 0) {
    console.warn(LOG_PREFIX, 'enrollment response missing collector_key');
    return { enrolled: false, collectorHash: null, tier: null };
  }

  await collectorHashStore.set(data.collector_key);

  // Persist the public collector id (safe to expose to the dashboard).
  if (typeof data.collector_id === 'string' && data.collector_id.length > 0) {
    await collectorIdStore.set(data.collector_id);
  }

  let appliedTier: Tier | null = null;
  if (typeof data.tier === 'number' && VALID_TIERS.includes(data.tier as Tier)) {
    try {
      await setTier(data.tier as Tier);
      appliedTier = data.tier as Tier;
    } catch (err) {
      console.warn(LOG_PREFIX, 'failed to apply enrollment tier:', err);
    }
  }

  console.log(LOG_PREFIX, 'enrolled collector; tier =', appliedTier ?? '(unchanged)');
  return { enrolled: true, collectorHash: data.collector_key, tier: appliedTier };
}
