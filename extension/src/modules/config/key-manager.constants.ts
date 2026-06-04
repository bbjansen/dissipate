/**
 * IDB schema + legacy chrome.storage key identifiers shared by the KeyManager
 * sub-modules. Kept in one leaf to avoid duplication across the IDB / legacy
 * / crypto helpers.
 */

export const DB_NAME = 'dissipate-secure-keys';
export const DB_VERSION = 1;
export const STORE_NAME = 'keys';
export const HMAC_KEY_RECORD = 'hmac-installation-key';
export const LEGACY_HMAC_BYTES_KEY = 'dissipate_hmac_key_bytes';

export const HMAC_ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;
