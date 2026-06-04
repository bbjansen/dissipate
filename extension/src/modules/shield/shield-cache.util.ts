/// <reference types="chrome"/>

import type {
  FlaggedAccountCacheEntry,
  ShieldCacheResponse,
} from '../../shared/types/shield.types';

import { LOCAL_CHECK_CACHE_TTL_MS } from './init.constants';

interface CacheValue {
  entry: FlaggedAccountCacheEntry | null;
  ts: number;
}

const localCheckCache = new Map<string, CacheValue>();

function sendToSW<T>(type: string, payload: unknown): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve((response?.data ?? response) as T);
      });
    } catch {
      resolve(null);
    }
  });
}

function evictStaleCacheEntries(): void {
  const now = Date.now();
  for (const [key, value] of localCheckCache) {
    if (now - value.ts >= LOCAL_CHECK_CACHE_TTL_MS) {
      localCheckCache.delete(key);
    }
  }
}

export async function checkHandle(rawHandle: string): Promise<FlaggedAccountCacheEntry | null> {
  const normalised = rawHandle.toLowerCase();

  const cached = localCheckCache.get(normalised);
  if (cached && Date.now() - cached.ts < LOCAL_CHECK_CACHE_TTL_MS) {
    return cached.entry;
  }

  if (cached) localCheckCache.delete(normalised);
  evictStaleCacheEntries();

  const result = await sendToSW<ShieldCacheResponse>('SHIELD_CHECK_ACCOUNT', {
    handle: normalised,
  });

  const entry = result?.flagged ? result.entry : null;
  localCheckCache.set(normalised, { entry, ts: Date.now() });

  return entry;
}

export function clearLocalCheckCache(): void {
  localCheckCache.clear();
}
