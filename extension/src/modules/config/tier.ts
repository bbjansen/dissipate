/* eslint-disable no-restricted-syntax -- tier.ts is a low-level KV primitive that wraps chrome.storage.local directly */
/**
 * tier.ts — Tier read/write and change notification.
 *
 * Tier is persisted in chrome.storage.local. When it changes, a broadcast
 * is written to chrome.storage.local under `dissipate_broadcast` so that
 * content scripts listening via chrome.storage.onChanged can forward the
 * change to the dashboard page via postMessage.
 */

/// <reference types="chrome"/>

import type { Tier } from './types';
import { VALID_TIERS } from './types';

const KEY_TIER = 'dissipate_tier';

// ── Storage helpers ───────────────────────────────────────────────────────────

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

// ── Change listeners ──────────────────────────────────────────────────────────

type TierChangeCallback = (tier: Tier) => void;

const listeners = new Set<TierChangeCallback>();

/**
 * Registers a callback that fires synchronously after a successful tier write.
 * Returns an unsubscribe function.
 */
export function onTierChange(cb: TierChangeCallback): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function notifyListeners(tier: Tier): void {
  for (const cb of listeners) {
    try {
      cb(tier);
    } catch {
      // Never let a listener crash the write path.
    }
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns the currently stored tier. Defaults to 1 when no value is stored
 * or the stored value is not a valid tier.
 */
export async function getTier(): Promise<Tier> {
  const stored = await localGet<Tier>(KEY_TIER);
  return VALID_TIERS.includes(stored as Tier) ? (stored as Tier) : 1;
}

/**
 * Persists the tier and notifies registered listeners.
 * Throws for invalid tier values.
 */
export async function setTier(tier: Tier): Promise<void> {
  if (!VALID_TIERS.includes(tier)) {
    throw new Error(`Invalid tier: ${String(tier)}. Must be 1, 2, or 3.`);
  }
  await localSet(KEY_TIER, tier);
  notifyListeners(tier);
}

/**
 * Broadcasts a tier change to the dashboard via chrome.storage.local.
 * Content scripts listen for storage changes and forward them to the
 * page via postMessage. Call this after setTier() to notify tabs that
 * cannot receive chrome.runtime.onMessage.
 */
export function broadcastTierChange(tier: Tier): void {
  try {
    chrome.storage.local.set({
      dissipate_broadcast: { type: 'dissipate:tier-changed', tier, ts: Date.now() },
    });
  } catch {
    // Best-effort broadcast.
  }
}
