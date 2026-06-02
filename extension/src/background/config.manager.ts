/// <reference types="chrome"/>

import {
  getOrCreateInstallationHmacKey,
  hasInstallationHmacKey,
} from '../shared/crypto/key-store';
import { validateApiBaseUrl, validateJwtToken } from './message-policy';

type Tier = 1 | 2 | 3;
export type Severity = 'low' | 'medium' | 'high' | 'critical';

const VALID_TIERS: Tier[] = [1, 2, 3];
const VALID_SEVERITIES: Severity[] = ['low', 'medium', 'high', 'critical'];

const KEY_TIER = 'dissipate_tier';
const KEY_HMAC = 'dissipate_hmac_key_bytes';
const KEY_COLLECTOR_HASH = 'dissipate_collector_hash';
const KEY_API_BASE_URL = 'dissipate_api_base_url';
const KEY_DEBUG = 'dissipate_debug';
const KEY_JWT_TOKEN = 'dissipate_jwt_token';
const KEY_WS_GATEWAY_URL = 'dissipate_ws_gateway_url';
const KEY_SHIELD_ENABLED = 'dissipate_shield_enabled';
const KEY_SHIELD_OVERLAY_ENABLED = 'dissipate_shield_overlay_enabled';
const KEY_SHIELD_OVERLAY_MIN_SEVERITY = 'dissipate_shield_overlay_min_severity';

// Default dev API base URL — override via setApiBaseUrl() in the popup
const DEFAULT_API_BASE_URL = 'http://localhost:3000';
const DEFAULT_WS_GATEWAY_URL = 'ws://localhost:3001';

const WS_URL_RE = /^wss?:\/\//;

function assertWsUrl(url: string): void {
  if (!WS_URL_RE.test(url)) {
    throw new Error(`Invalid URL: ${url}. Must start with ws:// or wss://.`);
  }
}

function localGet<T>(key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get([key], (result) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(result[key] as T | undefined);
    });
  });
}

function localSet(key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ [key]: value }, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

function sessionGet<T>(key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    chrome.storage.session.get([key], (result) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(result[key] as T | undefined);
    });
  });
}

function sessionSet(key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.session.set({ [key]: value }, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

function sessionRemove(key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.session.remove(key, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

/**
 * ConfigManager exposes the privileged configuration surface of the
 * extension. Writes that are routed via chrome.runtime messages are gated
 * by the runtime message policy — see `message-policy.ts` and the SW
 * message router. The setter validators here are the last line of defence;
 * they re-run independently of the policy so corrupt values cannot be
 * persisted even if the policy is misconfigured.
 *
 * HMAC installation key storage:
 *   The non-extractable CryptoKey lives in IndexedDB via key-store.ts
 *   (HIGH-9). The legacy raw-byte storage under chrome.storage.local is
 *   kept for content-script callers that cannot reach the SW IDB. Legacy
 *   bytes are migrated to the non-extractable key on first SW boot after
 *   upgrade.
 */
export class ConfigManager {
  async getTier(): Promise<Tier> {
    const stored = await localGet<Tier>(KEY_TIER);
    return VALID_TIERS.includes(stored as Tier) ? (stored as Tier) : 1;
  }

  async setTier(tier: Tier): Promise<void> {
    if (!VALID_TIERS.includes(tier)) {
      throw new Error(`Invalid tier: ${String(tier)}. Must be 1, 2, or 3.`);
    }
    return localSet(KEY_TIER, tier);
  }

  /**
   * Legacy raw-byte HMAC key accessor. Retained for callers that cannot
   * use the non-extractable CryptoKey path (content scripts that lack
   * access to the SW IndexedDB origin). Prefer `getOrCreateHmacKey()` in
   * the service worker.
   */
  async getHmacKeyBytes(): Promise<ArrayBuffer | null> {
    const stored = await localGet<number[]>(KEY_HMAC);
    // Stored as number[] for JSON-serializability
    if (Array.isArray(stored)) return new Uint8Array(stored).buffer;
    return null;
  }

  async setHmacKeyBytes(bytes: ArrayBuffer): Promise<void> {
    // ArrayBuffer is not JSON-serializable; store as plain number array
    const arr = Array.from(new Uint8Array(bytes));
    return localSet(KEY_HMAC, arr);
  }

  /**
   * Returns the installation HMAC CryptoKey. Generates one on first call;
   * migrates any legacy raw-bytes entry transparently. The returned key is
   * non-extractable — callers must use it directly for `crypto.subtle.sign`.
   */
  async getOrCreateHmacKey(): Promise<CryptoKey> {
    return getOrCreateInstallationHmacKey();
  }

  /**
   * Returns true iff the IDB-backed key already exists (used by routers
   * to reject observation batches that arrive before initialisation).
   */
  async hasHmacKey(): Promise<boolean> {
    return hasInstallationHmacKey();
  }

  async getCollectorHash(): Promise<string | null> {
    const stored = await localGet<string>(KEY_COLLECTOR_HASH);
    return typeof stored === 'string' ? stored : null;
  }

  async setCollectorHash(hash: string): Promise<void> {
    return localSet(KEY_COLLECTOR_HASH, hash);
  }

  async getApiBaseUrl(): Promise<string> {
    const stored = await localGet<string>(KEY_API_BASE_URL);
    if (typeof stored === 'string') {
      const validated = validateApiBaseUrl(stored);
      if (validated.ok) return validated.normalised;
    }
    return DEFAULT_API_BASE_URL;
  }

  /**
   * Persists an API base URL after revalidating against the allowlist
   * (HIGH-6). Returns the normalised URL on success.
   */
  async setApiBaseUrl(candidate: unknown): Promise<string> {
    const validated = validateApiBaseUrl(candidate);
    if (!validated.ok) {
      throw new Error(`Refusing to set API base URL: ${validated.reason}`);
    }
    await localSet(KEY_API_BASE_URL, validated.normalised);
    return validated.normalised;
  }

  async getDebug(): Promise<boolean> {
    const stored = await localGet<boolean>(KEY_DEBUG);
    return stored === true;
  }

  async setDebug(enabled: boolean): Promise<void> {
    return localSet(KEY_DEBUG, enabled);
  }

  /**
   * Returns the stored JWT, re-validating its shape and alg=RS256 on read
   * so a corrupt or downgraded token cannot escape the storage layer
   * (HIGH-7/HIGH-8).
   */
  async getJwtToken(): Promise<string | null> {
    const stored = await sessionGet<string>(KEY_JWT_TOKEN);
    if (typeof stored !== 'string') return null;
    const validated = validateJwtToken(stored);
    return validated.ok ? validated.token : null;
  }

  /**
   * Persists a JWT only after structural validation and an RS256 header
   * check (HIGH-7/HIGH-8). The extension does not verify the signature —
   * the API verifies on use — but it does reject HS256 and "none".
   */
  async setJwtToken(candidate: unknown): Promise<void> {
    const validated = validateJwtToken(candidate);
    if (!validated.ok) {
      throw new Error(`Refusing to set JWT: ${validated.reason}`);
    }
    return sessionSet(KEY_JWT_TOKEN, validated.token);
  }

  async clearJwtToken(): Promise<void> {
    return sessionRemove(KEY_JWT_TOKEN);
  }

  async getWsGatewayUrl(): Promise<string> {
    const stored = await localGet<string>(KEY_WS_GATEWAY_URL);
    return typeof stored === 'string' ? stored : DEFAULT_WS_GATEWAY_URL;
  }

  async setWsGatewayUrl(url: string): Promise<void> {
    assertWsUrl(url);
    return localSet(KEY_WS_GATEWAY_URL, url);
  }

  async getShieldEnabled(): Promise<boolean> {
    const stored = await localGet<boolean>(KEY_SHIELD_ENABLED);
    // Shield is enabled by default for tier 2+
    return stored !== false;
  }

  async setShieldEnabled(enabled: boolean): Promise<void> {
    return localSet(KEY_SHIELD_ENABLED, enabled);
  }

  async getOverlayEnabled(): Promise<boolean> {
    const stored = await localGet<boolean>(KEY_SHIELD_OVERLAY_ENABLED);
    // Overlay is enabled by default
    return stored !== false;
  }

  async setOverlayEnabled(enabled: boolean): Promise<void> {
    return localSet(KEY_SHIELD_OVERLAY_ENABLED, enabled);
  }

  async getOverlayMinSeverity(): Promise<Severity> {
    const stored = await localGet<Severity>(KEY_SHIELD_OVERLAY_MIN_SEVERITY);
    return VALID_SEVERITIES.includes(stored as Severity) ? (stored as Severity) : 'low';
  }

  async setOverlayMinSeverity(severity: Severity): Promise<void> {
    if (!VALID_SEVERITIES.includes(severity)) {
      throw new Error(`Invalid severity: ${severity}. Must be low, medium, high, or critical.`);
    }
    return localSet(KEY_SHIELD_OVERLAY_MIN_SEVERITY, severity);
  }
}

export const __configKeys = {
  KEY_TIER,
  KEY_API_BASE_URL,
  KEY_JWT_TOKEN,
  DEFAULT_API_BASE_URL,
} as const;
