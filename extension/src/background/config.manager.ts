/// <reference types="chrome"/>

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

const HTTP_URL_RE = /^https?:\/\//;
const WS_URL_RE = /^wss?:\/\//;

function assertHttpUrl(url: string): void {
  if (!HTTP_URL_RE.test(url)) {
    throw new Error(`Invalid URL: ${url}. Must start with http:// or https://.`);
  }
}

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

function localRemove(key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.remove(key, () => {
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

  async getCollectorHash(): Promise<string | null> {
    const stored = await localGet<string>(KEY_COLLECTOR_HASH);
    return typeof stored === 'string' ? stored : null;
  }

  async setCollectorHash(hash: string): Promise<void> {
    return localSet(KEY_COLLECTOR_HASH, hash);
  }

  async getApiBaseUrl(): Promise<string> {
    const stored = await localGet<string>(KEY_API_BASE_URL);
    return typeof stored === 'string' ? stored : DEFAULT_API_BASE_URL;
  }

  async setApiBaseUrl(url: string): Promise<void> {
    assertHttpUrl(url);
    return localSet(KEY_API_BASE_URL, url);
  }

  async getDebug(): Promise<boolean> {
    const stored = await localGet<boolean>(KEY_DEBUG);
    return stored === true;
  }

  async setDebug(enabled: boolean): Promise<void> {
    return localSet(KEY_DEBUG, enabled);
  }

  async getJwtToken(): Promise<string | null> {
    const stored = await sessionGet<string>(KEY_JWT_TOKEN);
    return typeof stored === 'string' ? stored : null;
  }

  async setJwtToken(token: string): Promise<void> {
    return sessionSet(KEY_JWT_TOKEN, token);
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
