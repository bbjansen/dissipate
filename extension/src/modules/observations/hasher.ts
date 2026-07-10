/**
 * Centralised HMAC-hashing for observation identifiers.
 *
 * This module provides the `pseudonymize` function that converts a
 * `RawObservation` into a `StoredObservation` by hashing all PII fields.
 *
 * Callers MUST NOT inline their own HMAC calls; use the primitives in
 * `../../shared/crypto/hmac` only through this module.
 */

import { hmacHex, sha256Hex } from '../../shared/crypto/hmac';

import { applyEngagementNoise, DEFAULT_DP_EPSILON } from './dp-noise';
import type { RawObservation, StoredObservation } from './types';

/**
 * Produces HMAC-SHA256 hex of a lower-cased identifier string.
 * Use for post IDs, author IDs, and URL tokens.
 */
export async function hashId(raw: string, key: CryptoKey): Promise<string> {
  return hmacHex(raw.toLowerCase(), key);
}

/**
 * Produces SHA-256 hex of arbitrary text (no key required — text is public content).
 */
export async function hashText(text: string): Promise<string> {
  return sha256Hex(text);
}

/**
 * Converts a `RawObservation` to a `StoredObservation` by pseudonymising
 * all PII fields with the caller-supplied HMAC key.
 *
 * `raw.raw_text` is consumed to build `text_hash` and `text_excerpt` and is
 * NOT stored on the returned object — it is intentionally discarded.
 */
export async function pseudonymize(
  raw: RawObservation,
  hmacKey: CryptoKey
): Promise<StoredObservation> {
  const [platform_post_id, platform_author_id, text_hash, ...urlHashes] = await Promise.all([
    hmacHex(raw.platform_post_id.toLowerCase(), hmacKey),
    hmacHex(raw.platform_author_id.toLowerCase(), hmacKey),
    sha256Hex(raw.raw_text),
    ...raw.urls.map((u) => hmacHex(u, hmacKey)),
  ]);

  const reply_to_id = raw.reply_to_id
    ? await hmacHex(raw.reply_to_id.toLowerCase(), hmacKey)
    : null;
  const repost_of_id = raw.repost_of_id
    ? await hmacHex(raw.repost_of_id.toLowerCase(), hmacKey)
    : null;

  const text_excerpt = raw.raw_text ? raw.raw_text.slice(0, 280) : null;

  const stored: StoredObservation = {
    platform: raw.platform,
    platform_post_id: platform_post_id!,
    platform_author_id: platform_author_id!,
    observed_at: raw.observed_at,
    obs_type: raw.obs_type,
    text_hash: text_hash!,
    text_length: raw.text_length,
    text_excerpt,
    language: raw.language ?? null,
    dp_epsilon: DEFAULT_DP_EPSILON,
    likes: raw.likes,
    reposts: raw.reposts,
    replies: raw.replies,
    quotes: raw.quotes,
    views: raw.views,
    bookmarks: raw.bookmarks,
    has_url: raw.has_url,
    has_media: raw.has_media,
    media_count: raw.media_count,
    hashtags: raw.hashtags,
    urls: urlHashes as string[],
    cascade_depth: raw.cascade_depth,
    reply_to_id,
    repost_of_id,
    conversation_id: raw.conversation_id ?? null,
    source_app: raw.source_app ?? null,
    possibly_sensitive: raw.possibly_sensitive ?? null,
    media_keys: raw.media_keys ?? [],
    media_urls: raw.media_urls ?? [],
    account_creation_date: raw.account_creation_date ?? null,
    followers: raw.followers ?? null,
    following: raw.following ?? null,
    location: raw.location ?? null,
    bot_score: null,
    session_id: raw.collector_session_id,
  };

  // Spend the DP budget on the engagement counters exactly once, so the stored
  // value equals what is later uploaded (dp_epsilon records the budget spent).
  return applyEngagementNoise(stored, DEFAULT_DP_EPSILON);
}
