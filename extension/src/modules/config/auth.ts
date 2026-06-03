/**
 * auth.ts — JWT token read/write/clear.
 *
 * Tokens are stored in chrome.storage.session (cleared when the browser
 * closes) and re-validated on every read against the RS256-only shape check
 * from message-policy.ts (HIGH-7/HIGH-8).
 *
 * This module does NOT verify the JWT signature; the API verifies on use.
 * It does reject HS256, "none", and structurally malformed tokens.
 */

/// <reference types="chrome"/>

import { validateJwtToken } from '../../background/message-policy';

const KEY_JWT_TOKEN = 'dissipate_jwt_token';

// ── Storage helpers ───────────────────────────────────────────────────────────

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

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns the stored JWT token after re-validating its shape and alg=RS256.
 * Returns null if no token is stored or the stored value fails validation.
 */
export async function getJwtToken(): Promise<string | null> {
  const stored = await sessionGet<string>(KEY_JWT_TOKEN);
  if (typeof stored !== 'string') return null;
  const validated = validateJwtToken(stored);
  return validated.ok ? validated.token : null;
}

/**
 * Persists a JWT after structural validation and RS256 header check.
 * Throws if the candidate fails validation — never persists a bad token.
 */
export async function setJwtToken(candidate: unknown): Promise<void> {
  const validated = validateJwtToken(candidate);
  if (!validated.ok) {
    throw new Error(`Refusing to set JWT: ${validated.reason}`);
  }
  return sessionSet(KEY_JWT_TOKEN, validated.token);
}

/**
 * Removes the stored JWT from session storage.
 */
export async function clearJwtToken(): Promise<void> {
  return sessionRemove(KEY_JWT_TOKEN);
}
