/**
 * HMAC-SHA256 pseudonymization utilities.
 *
 * Key contract:
 * - Per-installation key (NOT per-platform). Same key used across all platforms
 *   so the same author on x_twitter and bluesky gets the same pseudonym locally.
 * - Key is stored as raw bytes in chrome.storage.local and loaded on each worker startup.
 * - HMAC output is always exactly 64 lowercase hex characters (SHA-256 = 32 bytes).
 * - Caller is responsible for lowercase normalization of author handles before calling hmacHex.
 *
 * dp_epsilon is NOT needed for Tier 1 HMAC output — it applies only to Tier 2 numeric fields.
 */

const ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;

export async function generateHmacKey(): Promise<CryptoKey> {
  // extractable: false — CryptoKey used inside the worker must not be extractable (ADR-006).
  // Use exportHmacKeyBytes() (which requires a separately generated extractable key) for storage.
  return crypto.subtle.generateKey(ALGORITHM, /* extractable */ false, [
    'sign',
  ]) as Promise<CryptoKey>;
}

export async function exportHmacKeyBytes(key: CryptoKey): Promise<ArrayBuffer> {
  return crypto.subtle.exportKey('raw', key);
}

export async function importHmacKey(rawKeyBytes: ArrayBuffer): Promise<CryptoKey> {
  // extractable: false — re-imported worker-side keys must not be extractable (ADR-006).
  return crypto.subtle.importKey('raw', rawKeyBytes, ALGORITHM, /* extractable */ false, ['sign']);
}

/**
 * Returns HMAC-SHA256(data, key) as 64 lowercase hex chars.
 * Input must be lowercased by caller for identifiers (handles, post IDs).
 */
export async function hmacHex(data: string, key: CryptoKey): Promise<string> {
  const encoded = new TextEncoder().encode(data);
  const signature = await crypto.subtle.sign('HMAC', key, encoded);
  return toHex(new Uint8Array(signature));
}

/**
 * Returns SHA-256(data) as 64 lowercase hex chars.
 * Used for text_hash (keyless — hash of public content).
 */
export async function sha256Hex(data: string): Promise<string> {
  const encoded = new TextEncoder().encode(data);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return toHex(new Uint8Array(digest));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
