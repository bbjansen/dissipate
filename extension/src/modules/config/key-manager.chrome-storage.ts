/// <reference types="chrome"/>

/**
 * Legacy chrome.storage.local helpers for the HMAC raw-byte path.
 *
 * Content scripts that cannot reach the SW's IndexedDB origin read the raw
 * bytes from chrome.storage.local. The service worker keeps that mirror in
 * sync until all consumers migrate to the IDB-backed CryptoKey.
 */

import { LEGACY_HMAC_BYTES_KEY } from './key-manager.constants';

interface ChromeStorageLocalLike {
  get(keys: string[], cb: (result: Record<string, unknown>) => void): void;
  set(items: Record<string, unknown>, cb?: () => void): void;
  remove(keys: string | string[], cb?: () => void): void;
}

export function getChromeStorageLocal(): ChromeStorageLocalLike | undefined {
  const storage = (globalThis as { chrome?: { storage?: { local?: unknown } } }).chrome?.storage
    ?.local;
  if (!storage) return undefined;
  const candidate = storage as Partial<ChromeStorageLocalLike>;
  if (typeof candidate.get !== 'function' || typeof candidate.set !== 'function') {
    return undefined;
  }
  return {
    get: candidate.get.bind(candidate),
    set: candidate.set.bind(candidate),
    remove:
      typeof candidate.remove === 'function'
        ? candidate.remove.bind(candidate)
        : (_keys, cb) => cb?.(),
  };
}

function isArrayBufferLike(value: unknown): value is ArrayBuffer {
  if (value instanceof ArrayBuffer) return true;
  const tag = Object.prototype.toString.call(value);
  if (tag !== '[object ArrayBuffer]' && tag !== '[object SharedArrayBuffer]') return false;
  return typeof (value as { byteLength?: unknown }).byteLength === 'number';
}

export function getLegacyHmacBytes(): Promise<ArrayBuffer | null> {
  const storage = getChromeStorageLocal();
  if (!storage) return Promise.resolve(null);
  return new Promise((resolve) => {
    storage.get([LEGACY_HMAC_BYTES_KEY], (result) => {
      const stored = result[LEGACY_HMAC_BYTES_KEY];
      if (isArrayBufferLike(stored)) {
        resolve(stored);
      } else if (stored instanceof Uint8Array) {
        resolve(stored.buffer.slice(stored.byteOffset, stored.byteOffset + stored.byteLength));
      } else if (
        stored &&
        typeof stored === 'object' &&
        ArrayBuffer.isView(stored as ArrayBufferView)
      ) {
        const view = stored as ArrayBufferView;
        resolve(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
      } else {
        resolve(null);
      }
    });
  });
}

export function deleteLegacyHmacBytes(): Promise<void> {
  const storage = getChromeStorageLocal();
  if (!storage) return Promise.resolve();
  return new Promise((resolve) => {
    storage.remove([LEGACY_HMAC_BYTES_KEY], () => resolve());
  });
}

export function getLegacyRawBytes(): Promise<number[] | null> {
  const storage = getChromeStorageLocal();
  if (!storage) return Promise.resolve(null);
  return new Promise((resolve) => {
    storage.get([LEGACY_HMAC_BYTES_KEY], (result) => {
      const stored = result[LEGACY_HMAC_BYTES_KEY];
      if (Array.isArray(stored)) resolve(stored as number[]);
      else resolve(null);
    });
  });
}

export function setLegacyRawBytes(bytes: ArrayBuffer): Promise<void> {
  const storage = getChromeStorageLocal();
  if (!storage) return Promise.resolve();
  const arr = Array.from(new Uint8Array(bytes));
  return new Promise((resolve, reject) => {
    storage.set({ [LEGACY_HMAC_BYTES_KEY]: arr }, () => {
      const err = (globalThis as { chrome?: { runtime?: { lastError?: { message?: string } } } })
        .chrome?.runtime?.lastError;
      if (err) reject(new Error(err.message ?? 'chrome.storage.local.set failed'));
      else resolve();
    });
  });
}
