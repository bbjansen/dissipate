/// <reference types="chrome"/>

type Tier = 1 | 2 | 3;
const VALID_TIERS: Tier[] = [1, 2, 3];

const KEY_TIER = 'dissipate_tier';
const KEY_HMAC = 'dissipate_hmac_key_bytes';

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
        if (stored instanceof ArrayBuffer) resolve(stored);
        else if (stored instanceof Uint8Array) resolve(stored.buffer);
        else resolve(null);
      });
    });
  }

  async setHmacKeyBytes(bytes: ArrayBuffer): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [KEY_HMAC]: bytes }, resolve);
    });
  }
}
