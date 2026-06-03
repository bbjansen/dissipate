/* eslint-disable no-restricted-syntax -- auth.ts is a low-level KV primitive that wraps chrome.storage.session directly */
/**
 * auth.ts — JWT token read/write/clear.
 *
 * Tokens are stored in chrome.storage.session (cleared when the browser
 * closes) and re-validated on every read against the RS256-only shape check
 * (HIGH-7/HIGH-8).
 *
 * This module does NOT verify the JWT signature; the API verifies on use.
 * It does reject HS256, "none", and structurally malformed tokens.
 */

/// <reference types="chrome"/>

// ── JWT validation (inlined from the former message-policy layer) ─────────────

const JWT_SHAPE_REGEX = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

interface JwtValidation {
  ok: true;
  token: string;
  alg: string;
}

interface JwtRejection {
  ok: false;
  reason: string;
}

function base64UrlDecodeToUtf8(segment: string): string {
  const padded = segment
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(segment.length + ((4 - (segment.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function validateJwtToken(candidate: unknown): JwtValidation | JwtRejection {
  if (typeof candidate !== 'string') {
    return { ok: false, reason: 'JWT must be a string' };
  }
  if (candidate.length < 20 || candidate.length > 4096) {
    return { ok: false, reason: 'JWT length out of bounds' };
  }
  if (!JWT_SHAPE_REGEX.test(candidate)) {
    return { ok: false, reason: 'JWT does not match base64url.base64url.base64url shape' };
  }
  const headerSegment = candidate.split('.')[0] ?? '';
  let headerJson: string;
  try {
    headerJson = base64UrlDecodeToUtf8(headerSegment);
  } catch (err) {
    return { ok: false, reason: `JWT header not base64url: ${(err as Error).message}` };
  }
  let header: unknown;
  try {
    header = JSON.parse(headerJson);
  } catch (err) {
    return { ok: false, reason: `JWT header not JSON: ${(err as Error).message}` };
  }
  if (!header || typeof header !== 'object') {
    return { ok: false, reason: 'JWT header not an object' };
  }
  const alg = (header as { alg?: unknown }).alg;
  if (alg !== 'RS256') {
    return { ok: false, reason: `JWT alg must be RS256, got ${String(alg)}` };
  }
  const typ = (header as { typ?: unknown }).typ;
  if (typ !== undefined && typ !== 'JWT') {
    return { ok: false, reason: `JWT typ must be JWT when present, got ${String(typ)}` };
  }
  return { ok: true, token: candidate, alg: 'RS256' };
}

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
