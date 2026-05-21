/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import { importHmacKey, hmacHex, sha256Hex } from '../shared/crypto/hmac';
import type { RawObservation, StoredObservation } from '../shared/types/observation.types';
import { getRepos, getStore } from './store';
import type { RoutingResult } from './types';
import { EXTENSION_VERSION, DEFAULT_DP_EPSILON } from './types';
import { laplaceNoise } from './dp-noise';

export async function pseudonymize(raw: RawObservation, hmacKey: CryptoKey): Promise<StoredObservation> {
  const [post_id_hash, author_id_hash, text_hash, ...urlHashes] = await Promise.all([
    hmacHex(raw.platform_post_id.toLowerCase(), hmacKey),
    hmacHex(raw.platform_author_id.toLowerCase(), hmacKey),
    sha256Hex(raw.raw_text),
    ...raw.urls.map(u => hmacHex(u, hmacKey)),
  ]);
  const reply_to_id_hash = raw.reply_to_id
    ? await hmacHex(raw.reply_to_id.toLowerCase(), hmacKey) : null;
  const repost_of_id_hash = raw.repost_of_id
    ? await hmacHex(raw.repost_of_id.toLowerCase(), hmacKey) : null;

  const textExcerpt = raw.raw_text ? raw.raw_text.slice(0, 280) : null;

  return {
    platform: raw.platform,
    post_id_hash,
    author_id_hash,
    observed_at: raw.observed_at,
    obs_type: raw.obs_type,
    text_hash,
    text_length: raw.text_length,
    text_excerpt: textExcerpt,
    language: raw.language ?? null,
    likes: raw.likes, reposts: raw.reposts, replies: raw.replies,
    quotes: raw.quotes, views: raw.views, bookmarks: raw.bookmarks,
    has_url: raw.has_url, has_media: raw.has_media,
    media_count: raw.media_count,
    hashtags: raw.hashtags,
    urls_hashed: urlHashes,
    cascade_depth: raw.cascade_depth,
    reply_to_id_hash,
    repost_of_id_hash,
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
}

export async function uploadToApi(
  observations: StoredObservation[],
  collectorHash: string,
  apiBaseUrl: string,
  tier: 2 | 3 = 3,
): Promise<void> {
  const items = observations.map(obs => {
    // Identity & classification
    const item: Record<string, unknown> = {
      platform: obs.platform,
      platform_post_id: obs.post_id_hash,
      platform_author_id: obs.author_id_hash,
      observed_at: obs.observed_at,
      obs_type: obs.obs_type,
      dp_epsilon: DEFAULT_DP_EPSILON,
    };

    // Text metadata (always sent -- needed for dedup and stats)
    item.text_hash = obs.text_hash;
    item.text_length = obs.text_length;
    item.language = obs.language;

    // Tier 3: full text for LLM enrichment + embeddings
    if (tier >= 3) {
      item.text_excerpt = obs.text_excerpt;
    }

    // Engagement metrics -- Laplace DP noise per ADR-006
    item.likes = laplaceNoise(obs.likes, DEFAULT_DP_EPSILON);
    item.reposts = laplaceNoise(obs.reposts, DEFAULT_DP_EPSILON);
    item.replies = laplaceNoise(obs.replies, DEFAULT_DP_EPSILON);
    item.quotes = laplaceNoise(obs.quotes, DEFAULT_DP_EPSILON);
    item.views = laplaceNoise(obs.views, DEFAULT_DP_EPSILON);
    item.bookmarks = laplaceNoise(obs.bookmarks, DEFAULT_DP_EPSILON);

    // Content signals
    item.has_url = obs.has_url;
    item.has_media = obs.has_media;
    item.media_count = obs.media_count;
    item.hashtags = obs.hashtags;
    item.urls = obs.urls_hashed;

    // Cascade / thread context
    item.cascade_depth = obs.cascade_depth;
    item.reply_to_id = obs.reply_to_id_hash;
    item.repost_of_id = obs.repost_of_id_hash;

    // Media URLs for stego/CLIP workers (all tiers -- images are public CDN links)
    if (obs.media_urls?.length) {
      item.platform_data = { media: obs.media_urls.map(url => ({ url })) };
    }

    // Tier 3: extended metadata
    if (tier >= 3) {
      item.source_app = obs.source_app ?? undefined;
      item.conversation_id = obs.conversation_id ?? undefined;
      item.possibly_sensitive = obs.possibly_sensitive ?? undefined;
      item.media_keys = obs.media_keys?.length ? obs.media_keys : undefined;
      item.account_creation_date = obs.account_creation_date ?? undefined;
      item.followers = obs.followers ?? undefined;
      item.following = obs.following ?? undefined;
      item.location = obs.location ?? undefined;
    }

    return item;
  });

  const response = await fetch(`${apiBaseUrl}/v1/observations/batch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': collectorHash,
    },
    body: JSON.stringify({ observations: items, extension_version: EXTENSION_VERSION, tier }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`API ${response.status}: ${text}`);
  }
}

const UPLOAD_QUEUE_KEY = 'dissipate_upload_queue';

export async function uploadWithRetry(
  observations: StoredObservation[],
  collectorHash: string,
  apiBaseUrl: string,
  tier: 2 | 3,
  maxRetries: number = 3,
): Promise<void> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      await uploadToApi(observations, collectorHash, apiBaseUrl, tier);

      // On success, check for queued failed batches and attempt to drain them
      await drainUploadQueue(collectorHash, apiBaseUrl, tier);
      return;
    } catch (err) {
      if (attempt === maxRetries - 1) {
        // All retries exhausted -- persist to queue for later retry
        await enqueueFailedBatch(observations);
        throw err;
      }
      const delay = 1000 * Math.pow(2, attempt); // 1s, 2s, 4s
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

async function enqueueFailedBatch(observations: StoredObservation[]): Promise<void> {
  try {
    const data = await new Promise<Record<string, unknown>>((resolve) => {
      chrome.storage.local.get({ [UPLOAD_QUEUE_KEY]: [] }, resolve);
    });
    const queue = (data[UPLOAD_QUEUE_KEY] as StoredObservation[][]) ?? [];
    queue.push(observations);
    // Cap queue at 50 batches (~5000 observations) to prevent unbounded storage growth
    while (queue.length > 50) queue.shift();
    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ [UPLOAD_QUEUE_KEY]: queue }, resolve);
    });
    console.warn('[Dissipate SW] Enqueued failed batch for later retry, queue depth:', queue.length);
  } catch (err) {
    console.warn('[Dissipate SW] Failed to enqueue batch:', err);
  }
}

async function drainUploadQueue(
  collectorHash: string,
  apiBaseUrl: string,
  tier: 2 | 3,
): Promise<void> {
  try {
    const data = await new Promise<Record<string, unknown>>((resolve) => {
      chrome.storage.local.get({ [UPLOAD_QUEUE_KEY]: [] }, resolve);
    });
    const queue = (data[UPLOAD_QUEUE_KEY] as StoredObservation[][]) ?? [];
    if (queue.length === 0) return;

    console.log('[Dissipate SW] Draining upload queue, batches:', queue.length);
    const remaining: StoredObservation[][] = [];

    for (const batch of queue) {
      try {
        await uploadToApi(batch, collectorHash, apiBaseUrl, tier);
      } catch {
        remaining.push(batch);
      }
    }

    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ [UPLOAD_QUEUE_KEY]: remaining }, resolve);
    });

    if (remaining.length > 0) {
      console.warn('[Dissipate SW] Upload queue partially drained, remaining:', remaining.length);
    } else {
      console.log('[Dissipate SW] Upload queue fully drained');
    }
  } catch (err) {
    console.warn('[Dissipate SW] Failed to drain upload queue:', err);
  }
}

export async function handleObservationBatch(
  payload: unknown,
  ensureHmacKey: () => Promise<void>,
): Promise<RoutingResult> {
  const configManager = new ConfigManager();
  const keyBytes = await configManager.getHmacKeyBytes();
  const rawBatch = payload as RawObservation[];
  console.log('[DISSIPATE D7] OBSERVATION_BATCH received, items:', rawBatch.length, '| hmacKey present:', !!keyBytes);
  if (!keyBytes) {
    console.warn('[DISSIPATE D7] HMAC key not set -- initializing and retrying...');
    await ensureHmacKey();
    const retryKeyBytes = await configManager.getHmacKeyBytes();
    if (!retryKeyBytes) {
      console.error('[DISSIPATE D7] HMAC key still not available after init -- dropping batch');
      return { handled: false };
    }
    // Retry with key now available
    return handleObservationBatch(payload, ensureHmacKey);
  }
  const hmacKey = await importHmacKey(keyBytes);
  const stored: StoredObservation[] = await Promise.all(
    rawBatch.map(r => pseudonymize(r, hmacKey))
  );

  // Debug mode: store hash->raw_handle mappings for algorithm verification
  const debugEnabled = await configManager.getDebug();
  if (debugEnabled) {
    try {
      const store = await getStore();
      for (let i = 0; i < stored.length; i++) {
        const raw = rawBatch[i]!;
        const obs = stored[i]!;
        await store.run(
          `INSERT OR IGNORE INTO debug_identity_map (hash, raw_value, field_type, platform)
           VALUES (?, ?, 'author', ?)`,
          [obs.author_id_hash, raw.platform_author_id, raw.platform],
        );
        await store.run(
          `INSERT OR IGNORE INTO debug_identity_map (hash, raw_value, field_type, platform)
           VALUES (?, ?, 'post', ?)`,
          [obs.post_id_hash, raw.platform_post_id, raw.platform],
        );
      }
    } catch (err) {
      console.warn('[Dissipate SW] Debug identity map storage failed:', err);
    }
  }

  // Tier 1: store locally in SQLite (direct, no sub-worker)
  try {
    const repos = await getRepos();
    for (const obs of stored) {
      await repos.accountRepo.upsert({
        author_id_hash: obs.author_id_hash,
        platform: obs.platform,
        first_seen_at: obs.observed_at,
        last_seen_at: obs.observed_at,
        obs_count: 0,
        followers: obs.followers ?? null,
        following: obs.following ?? null,
        location: obs.location ?? null,
      });
      await repos.accountRepo.incrementObsCount(obs.author_id_hash);
      await repos.obsRepo.upsert(obs);
    }
  } catch (err) {
    console.warn('[Dissipate SW] Tier 1 storage failed:', err);
  }

  console.log('[DISSIPATE D8] Tier 1 stored', stored.length, 'observations locally');

  // Upload to API if tier >= 2 and collector hash is configured
  const tier = await configManager.getTier();
  const collectorHash = await configManager.getCollectorHash();
  const apiBaseUrl = await configManager.getApiBaseUrl();
  console.log('[DISSIPATE D9] Upload | tier:', tier, '| collectorHash:', collectorHash ? 'SET' : 'NULL');
  if (tier >= 2 && collectorHash) {
    uploadWithRetry(stored, collectorHash, apiBaseUrl, tier as 2 | 3)
      .then(() => {
        chrome.storage.local.set({
          dissipate_last_sync_time: new Date().toISOString(),
          dissipate_pending_sync: 0,
        });
        console.log('[DISSIPATE D9] Tier 2 upload succeeded, sync time recorded');
      })
      .catch((err: unknown) => {
        const errMsg = err instanceof Error ? err.message : String(err);
        chrome.storage.local.get({ dissipate_pending_sync: 0 }, (data) => {
          chrome.storage.local.set({
            dissipate_pending_sync: ((data['dissipate_pending_sync'] as number) ?? 0) + stored.length,
            dissipate_last_upload_error: `${new Date().toISOString()} -- ${errMsg}`,
          });
        });
        console.warn('[DISSIPATE D9] Tier 2 upload failed after retries:', err);
      });
  }

  return { handled: true };
}
