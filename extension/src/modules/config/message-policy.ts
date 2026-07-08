/// <reference types="chrome"/>

/**
 * Runtime message policy for the background service worker.
 *
 * Threat model:
 *   chrome.runtime.onMessage delivers messages from BOTH internal extension
 *   contexts (popup, options, other extension pages) AND any content script
 *   the extension has injected on a host page. A compromised host page can
 *   execute arbitrary script in the content-script's isolated world but
 *   still talk to the SW. If we accept privileged messages (set API URL,
 *   set JWT, rotate HMAC key) from content scripts we hand the attacker
 *   full control over where the user's auth token goes.
 *
 * Defence:
 *   - Privileged messages MUST originate from an extension page. The MV3
 *     contract: `sender.id === chrome.runtime.id` AND `sender.tab` is
 *     undefined AND (`sender.url`/`sender.origin`, when present, has the
 *     `chrome-extension://<our-id>` scheme).
 *   - Content-script messages always carry `sender.tab` set to the tab the
 *     content script runs in, regardless of the host page. That alone is a
 *     reliable disqualifier for privileged ops.
 *   - SET_API_BASE_URL is further restricted to a fixed allowlist of hosts.
 *   - SET_JWT_TOKEN payloads must be syntactically valid RS256 JWTs.
 */

export const PRIVILEGED_MESSAGE_TYPES = new Set([
  'SET_API_BASE_URL',
  'SET_JWT_TOKEN',
  'CLEAR_JWT_TOKEN',
  'ROTATE_HMAC_KEY',
  'SET_TIER',
]);

export const CONTENT_SCRIPT_MESSAGE_TYPES = new Set(['OBSERVATION_BATCH', 'SELECTOR_VALIDATION']);

/**
 * Hosts whose tabs are trusted to invoke the generic `RPC` bridge (the Shield
 * dashboard). RPC only exposes local reads + non-privileged UI preference
 * writes, but we still gate it on origin so a compromised host page running in
 * another content script's isolated world (e.g. x.com) cannot read the user's
 * local observation store. Matches the dashboard-bridge content_scripts
 * origins in manifest.json.
 */
const DASHBOARD_SENDER_HOSTNAMES: ReadonlySet<string> = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
  'dissipate.com',
]);

/**
 * True when the sender is a tab (or extension page) on one of the dashboard
 * origins. Relies on `sender.tab.url`, which Chrome populates when the
 * extension holds host permission for the tab's URL — the case for all
 * dashboard-bridge origins.
 */
function isDashboardSender(sender: chrome.runtime.MessageSender | undefined): boolean {
  const url = sender?.tab?.url ?? sender?.url;
  if (typeof url !== 'string' || url.length === 0) return false;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return DASHBOARD_SENDER_HOSTNAMES.has(host) || host.endsWith('.dissipate.com');
}

/**
 * Hosts that the extension is willing to use as the API origin. The audit
 * mandates a hardcoded allowlist — wildcards or runtime-supplied lists would
 * defeat the purpose of validating SET_API_BASE_URL. localhost variants are
 * permitted to support local development without rebuilding the extension.
 */
const ALLOWED_API_HOSTNAMES: ReadonlySet<string> = new Set([
  'api.dissipate.app',
  'localhost',
  '127.0.0.1',
  '[::1]',
]);

const ALLOWED_API_SCHEMES: ReadonlySet<string> = new Set(['https:', 'http:']);

const JWT_SHAPE_REGEX = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export type SenderClass = 'internal' | 'content-script' | 'external' | 'unknown';

export interface SenderInspection {
  classification: SenderClass;
  reason?: string;
}

/**
 * Classifies a `chrome.runtime.MessageSender` for the purposes of authorising
 * privileged operations. Returns `'internal'` only when we can prove the
 * message came from one of our own extension pages.
 */
export function classifySender(sender: chrome.runtime.MessageSender | undefined): SenderInspection {
  if (!sender) {
    return { classification: 'unknown', reason: 'sender object missing' };
  }
  const ourId = (globalThis as { chrome?: typeof chrome }).chrome?.runtime?.id;
  if (sender.id && ourId && sender.id !== ourId) {
    return { classification: 'external', reason: `sender.id ${sender.id} != runtime.id` };
  }
  if (sender.tab) {
    // Content scripts always carry a tab; popup/options/SW do not.
    return { classification: 'content-script', reason: 'sender.tab present' };
  }
  // Some MV3 builds omit sender.url for the SW itself; when present, require
  // the chrome-extension scheme so a misconfigured host cannot impersonate us.
  if (sender.url) {
    let parsed: URL;
    try {
      parsed = new URL(sender.url);
    } catch {
      return { classification: 'unknown', reason: 'sender.url unparseable' };
    }
    if (parsed.protocol !== 'chrome-extension:' && parsed.protocol !== 'moz-extension:') {
      return { classification: 'external', reason: `sender.url scheme ${parsed.protocol}` };
    }
  }
  return { classification: 'internal' };
}

export interface AuthorisationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Returns the authorisation decision for a (messageType, sender) pair.
 * Internal messages get full access; content scripts may only emit the
 * data-collection message types.
 */
export function authoriseMessage(
  messageType: string,
  sender: chrome.runtime.MessageSender | undefined
): AuthorisationResult {
  const inspection = classifySender(sender);
  // Generic dashboard RPC bridge — gated on origin, not just sender class.
  if (messageType === 'RPC') {
    if (inspection.classification === 'internal') {
      return { allowed: true };
    }
    if (inspection.classification === 'content-script' && isDashboardSender(sender)) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `RPC rejected: ${inspection.classification} is not a trusted dashboard sender`,
    };
  }
  if (PRIVILEGED_MESSAGE_TYPES.has(messageType)) {
    if (inspection.classification !== 'internal') {
      return {
        allowed: false,
        reason: `privileged message ${messageType} rejected: ${inspection.classification} (${inspection.reason ?? 'no reason'})`,
      };
    }
    return { allowed: true };
  }
  if (CONTENT_SCRIPT_MESSAGE_TYPES.has(messageType)) {
    // Both internal pages and content scripts are allowed to push data.
    if (
      inspection.classification === 'content-script' ||
      inspection.classification === 'internal'
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `data message ${messageType} rejected: ${inspection.classification}`,
    };
  }
  // Unknown message types: only internal callers may probe.
  if (inspection.classification === 'internal') {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `unknown message ${messageType} from ${inspection.classification}`,
  };
}

export interface ApiBaseUrlValidation {
  ok: true;
  normalised: string;
}

export interface ApiBaseUrlRejection {
  ok: false;
  reason: string;
}

/**
 * Validates a candidate API base URL against the hardcoded allowlist.
 * Returns the normalised origin (scheme + host + optional port) on success.
 */
export function validateApiBaseUrl(candidate: unknown): ApiBaseUrlValidation | ApiBaseUrlRejection {
  if (typeof candidate !== 'string' || candidate.length === 0) {
    return { ok: false, reason: 'API base URL must be a non-empty string' };
  }
  if (candidate.length > 256) {
    return { ok: false, reason: 'API base URL exceeds 256 chars' };
  }
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, reason: 'API base URL is not a valid URL' };
  }
  if (!ALLOWED_API_SCHEMES.has(parsed.protocol)) {
    return { ok: false, reason: `scheme ${parsed.protocol} not allowed` };
  }
  if (
    parsed.protocol === 'http:' &&
    parsed.hostname !== 'localhost' &&
    parsed.hostname !== '127.0.0.1' &&
    parsed.hostname !== '[::1]'
  ) {
    return { ok: false, reason: 'http scheme only allowed for localhost' };
  }
  // Strip any auth/path/query/fragment — only the origin is meaningful.
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'API base URL must not carry credentials' };
  }
  if (parsed.search || parsed.hash) {
    return { ok: false, reason: 'API base URL must not carry query or fragment' };
  }
  // URL keeps brackets around IPv6 hostnames; normalise to match the allowlist.
  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_API_HOSTNAMES.has(hostname)) {
    return { ok: false, reason: `host ${hostname} not on allowlist` };
  }
  // Reject anything but a bare origin to avoid open-redirect-style abuse.
  const pathname = parsed.pathname.replace(/\/+$/u, '');
  if (pathname !== '' && pathname !== '/') {
    return { ok: false, reason: 'API base URL must not include a path' };
  }
  const port = parsed.port ? `:${parsed.port}` : '';
  return { ok: true, normalised: `${parsed.protocol}//${hostname}${port}` };
}

export interface JwtValidation {
  ok: true;
  token: string;
  alg: string;
}

export interface JwtRejection {
  ok: false;
  reason: string;
}

/**
 * Validates that a candidate JWT is syntactically well-formed and was signed
 * with RS256. We do NOT verify the signature here — the extension does not
 * carry the API's public key. The API verifies on use; this guard exists to
 * stop obviously bogus tokens (or non-strings) from being stored.
 */
export function validateJwtToken(candidate: unknown): JwtValidation | JwtRejection {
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

function base64UrlDecodeToUtf8(segment: string): string {
  // Convert base64url -> base64.
  const padded = segment
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(segment.length + ((4 - (segment.length % 4)) % 4), '=');
  // atob is available in MV3 SW global scope and in jsdom.
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/**
 * Exported only so tests and adjacent modules can assert against the same
 * data the policy uses.
 */
export const __policyInternals = {
  ALLOWED_API_HOSTNAMES,
  ALLOWED_API_SCHEMES,
  JWT_SHAPE_REGEX,
} as const;
