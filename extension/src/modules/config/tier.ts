/**
 * tier.ts — Tier read/write and change notification.
 *
 * Tier is persisted via the typed tier-state KV namespace. When it changes, a
 * broadcast is written via the notifications KV namespace so that content
 * scripts listening via chrome.storage.onChanged can forward the change to the
 * dashboard page via postMessage.
 */

import { broadcastStore } from '../../storage/kv/namespaces/notifications.kv';
import { tierStore } from '../../storage/kv/namespaces/tier-state.kv';

import type { Tier } from './types';
import { VALID_TIERS } from './types';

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
  const stored = await tierStore.get();
  return stored !== null && VALID_TIERS.includes(stored as Tier) ? (stored as Tier) : 1;
}

/**
 * Persists the tier and notifies registered listeners.
 * Throws for invalid tier values.
 */
export async function setTier(tier: Tier): Promise<void> {
  if (!VALID_TIERS.includes(tier)) {
    throw new Error(`Invalid tier: ${String(tier)}. Must be 1, 2, or 3.`);
  }
  await tierStore.set(tier);
  notifyListeners(tier);
}

/**
 * Broadcasts a tier change to the dashboard via the notifications KV namespace.
 * Content scripts listen for storage changes and forward them to the page via
 * postMessage. Call this after setTier() to notify tabs that cannot receive
 * chrome.runtime.onMessage.
 */
export function broadcastTierChange(tier: Tier): void {
  broadcastStore.set({ type: 'dissipate:tier-changed', tier, ts: Date.now() }).catch(() => {
    // Best-effort broadcast.
  });
}
