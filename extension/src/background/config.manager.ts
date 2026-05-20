/// <reference types="chrome"/>

type Tier = 1 | 2 | 3;
const VALID_TIERS: Tier[] = [1, 2, 3];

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

export class ConfigManager {
  async getTier(): Promise<Tier> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_TIER], (result) => {
        const stored = result[KEY_TIER];
        resolve((VALID_TIERS.includes(stored as Tier) ? stored : 1) as Tier);
      });
    });
  }

  async setTier(tier: Tier): Promise<void> {
    if (!VALID_TIERS.includes(tier)) {
      return Promise.reject(new Error(`Invalid tier: ${String(tier)}. Must be 1, 2, or 3.`));
    }
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_TIER]: tier }, resolve);
    });
  }

  async getHmacKeyBytes(): Promise<ArrayBuffer | null> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_HMAC], (result) => {
        const stored = result[KEY_HMAC];
        // Stored as number[] for JSON-serializability
        if (Array.isArray(stored)) resolve(new Uint8Array(stored as number[]).buffer);
        else resolve(null);
      });
    });
  }

  async setHmacKeyBytes(bytes: ArrayBuffer): Promise<void> {
    // ArrayBuffer is not JSON-serializable; store as plain number array
    const arr = Array.from(new Uint8Array(bytes));
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_HMAC]: arr }, resolve);
    });
  }

  async getCollectorHash(): Promise<string | null> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_COLLECTOR_HASH], (result) => {
        const stored = result[KEY_COLLECTOR_HASH];
        resolve(typeof stored === 'string' ? stored : null);
      });
    });
  }

  async setCollectorHash(hash: string): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_COLLECTOR_HASH]: hash }, resolve);
    });
  }

  async getApiBaseUrl(): Promise<string> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_API_BASE_URL], (result) => {
        const stored = result[KEY_API_BASE_URL];
        resolve(typeof stored === 'string' ? stored : DEFAULT_API_BASE_URL);
      });
    });
  }

  async setApiBaseUrl(url: string): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_API_BASE_URL]: url }, resolve);
    });
  }

  async getDebug(): Promise<boolean> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_DEBUG], (result) => {
        resolve(result[KEY_DEBUG] === true);
      });
    });
  }

  async setDebug(enabled: boolean): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_DEBUG]: enabled }, resolve);
    });
  }

  async getJwtToken(): Promise<string | null> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_JWT_TOKEN], (result) => {
        const stored = result[KEY_JWT_TOKEN];
        resolve(typeof stored === 'string' ? stored : null);
      });
    });
  }

  async setJwtToken(token: string): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_JWT_TOKEN]: token }, resolve);
    });
  }

  async clearJwtToken(): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.remove(KEY_JWT_TOKEN, resolve);
    });
  }

  async getWsGatewayUrl(): Promise<string> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_WS_GATEWAY_URL], (result) => {
        const stored = result[KEY_WS_GATEWAY_URL];
        resolve(typeof stored === 'string' ? stored : DEFAULT_WS_GATEWAY_URL);
      });
    });
  }

  async setWsGatewayUrl(url: string): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_WS_GATEWAY_URL]: url }, resolve);
    });
  }

  async getShieldEnabled(): Promise<boolean> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_SHIELD_ENABLED], (result) => {
        // Shield is enabled by default for tier 2+
        resolve(result[KEY_SHIELD_ENABLED] !== false);
      });
    });
  }

  async setShieldEnabled(enabled: boolean): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_SHIELD_ENABLED]: enabled }, resolve);
    });
  }

  async getOverlayEnabled(): Promise<boolean> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_SHIELD_OVERLAY_ENABLED], (result) => {
        // Overlay is enabled by default
        resolve(result[KEY_SHIELD_OVERLAY_ENABLED] !== false);
      });
    });
  }

  async setOverlayEnabled(enabled: boolean): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_SHIELD_OVERLAY_ENABLED]: enabled }, resolve);
    });
  }

  async getOverlayMinSeverity(): Promise<string> {
    return new Promise((resolve) => {
      chrome.storage.local.get([KEY_SHIELD_OVERLAY_MIN_SEVERITY], (result) => {
        const stored = result[KEY_SHIELD_OVERLAY_MIN_SEVERITY];
        const valid = ['low', 'medium', 'high', 'critical'];
        resolve(valid.includes(stored as string) ? (stored as string) : 'low');
      });
    });
  }

  async setOverlayMinSeverity(severity: string): Promise<void> {
    const valid = ['low', 'medium', 'high', 'critical'];
    if (!valid.includes(severity)) {
      return Promise.reject(new Error(`Invalid severity: ${severity}. Must be low, medium, high, or critical.`));
    }
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_SHIELD_OVERLAY_MIN_SEVERITY]: severity }, resolve);
    });
  }
}
