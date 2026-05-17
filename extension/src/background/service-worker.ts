/// <reference types="chrome"/>

import { ConfigManager } from './config.manager';
import { importHmacKey, hmacHex, sha256Hex } from '../shared/crypto/hmac';
import type { RawObservation, StoredObservation } from '../shared/types/observation.types';

// MV3 Service Workers terminate after ~30s of inactivity.
// chrome.alarms is the only reliable keep-alive mechanism — it wakes the SW
// on a schedule. No persistent background page is available in MV3.
const KEEPALIVE_ALARM = 'dissipate_keepalive';

const pipelineWorker = new Worker(
  new URL('../workers/pipeline.worker.ts', import.meta.url),
  { type: 'module' },
);

chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.4 }); // Every ~25s

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    // No-op: alarm wakes the SW; nothing to do for Tier 1.
  }
});

chrome.runtime.onInstalled.addListener(() => { ensureHmacKey().catch(console.error); });

async function ensureHmacKey(): Promise<void> {
  const configManager = new ConfigManager();
  let bytes = await configManager.getHmacKeyBytes();
  if (!bytes) {
    const key = await crypto.subtle.generateKey(
      { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']
    );
    const exported = await crypto.subtle.exportKey('raw', key);
    await configManager.setHmacKeyBytes(new Uint8Array(exported));
  }
}

async function pseudonymize(raw: RawObservation, hmacKey: CryptoKey): Promise<StoredObservation> {
  const [post_id_hash, author_id_hash, text_hash, ...urlHashes] = await Promise.all([
    hmacHex(raw.platform_post_id.toLowerCase(), hmacKey),
    hmacHex(raw.platform_author_id.toLowerCase(), hmacKey),
    sha256Hex(raw.raw_text),
    ...raw.urls.map(u => hmacHex(u, hmacKey)),
  ]);
  return {
    platform: raw.platform,
    post_id_hash,
    author_id_hash,
    observed_at: raw.observed_at,
    obs_type: raw.obs_type,
    text_hash,
    text_length: raw.text_length,
    likes: raw.likes, reposts: raw.reposts, replies: raw.replies,
    quotes: raw.quotes, views: raw.views, bookmarks: raw.bookmarks,
    has_url: raw.has_url, has_media: raw.has_media,
    media_count: raw.media_count,
    hashtags: raw.hashtags,
    urls_hashed: urlHashes,
    cascade_depth: raw.cascade_depth,
    bot_score: null,
    session_id: raw.collector_session_id,
  };
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  routeMessage(message as MessageEnvelope).then(sendResponse).catch(err => {
    sendResponse({ handled: false, error: String(err) });
  });
  return true; // Keep message channel open for async handlers
});

export interface MessageEnvelope {
  type: string;
  payload: unknown;
}

export interface RoutingResult {
  handled: boolean;
  error?: string;
}

/**
 * Routes an incoming chrome.runtime message to its handler.
 * Exported for unit testing; not part of the extension public API.
 */
export async function routeMessage(message: MessageEnvelope): Promise<RoutingResult> {
  switch (message.type) {
    case 'OBSERVATION_BATCH': {
      const configManager = new ConfigManager();
      const keyBytes = await configManager.getHmacKeyBytes();
      if (!keyBytes) return { handled: false };
      const hmacKey = await importHmacKey(keyBytes);
      const stored: StoredObservation[] = await Promise.all(
        (message.payload as RawObservation[]).map(r => pseudonymize(r, hmacKey))
      );
      pipelineWorker.postMessage({ type: 'OBSERVATION_BATCH', payload: { observations: stored } });
      return { handled: true };
    }

    case 'SELECTOR_VALIDATION':
      console.debug('[Dissipate SW] Selector validation:', message.payload);
      return { handled: true };

    default:
      return { handled: false, error: `Unknown message type: ${message.type}` };
  }
}
