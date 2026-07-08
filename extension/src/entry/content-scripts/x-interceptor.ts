/* eslint-disable max-params -- This file overrides XMLHttpRequest.prototype.open
   which has a 5-parameter native signature (method, url, async?, user?, password?).
   Reducing the arity would break pages that call open() with 3+ positional args. */
// MAIN world content script — executes in the page's JavaScript context.
// Has NO access to chrome.* extension APIs.
// Communicates with the isolated-world bootstrap.ts bridge via window.postMessage.
import { BlueskyInterceptor } from '../../platform/bluesky/bluesky.interceptor';
import { interceptorRegistry } from '../../platform/interceptor.registry';
import { MastodonInterceptor } from '../../platform/mastodon/mastodon.interceptor';
import { TwitterInterceptor } from '../../platform/twitter/twitter.interceptor';
import type { RawObservation } from '../../shared/types/observation.types';

// Register the pluggable per-platform interceptors. Registration order is match
// priority; the URL predicates are mutually exclusive (X GraphQL/REST paths vs
// Bluesky /xrpc/app.bsky.feed.* paths vs Mastodon /api/v1/timelines/* paths) so
// order is not significant here.
interceptorRegistry.register(new TwitterInterceptor());
interceptorRegistry.register(new BlueskyInterceptor());
interceptorRegistry.register(new MastodonInterceptor());

const SESSION_ID = crypto.randomUUID();
const DISSIPATE_MSG_TYPE = 'DISSIPATE_OBSERVATIONS';

// Guard: prevent double-injection if the script is somehow loaded twice.
const WIN = window as Window & { __dissipateActive?: boolean };
if (WIN.__dissipateActive) {
  console.warn('[DISSIPATE] double-injection detected — skipping');
  // Stop execution for this copy. Use a throw that will be silently caught
  // by the IIFE wrapper so the page is unaffected.
  throw new Error('dissipate:already-active');
}
WIN.__dissipateActive = true;

// ── DEBUG ─────────────────────────────────────────────────────────────────────
console.log('[DISSIPATE D1] interceptor loaded, session:', SESSION_ID.slice(0, 8));

// Deduplication: skip the same post within a 60-second window
const seenIds = new Map<string, number>();
const DEDUPE_WINDOW_MS = 60_000;

function deduplicateAndPost(batch: RawObservation[]): void {
  const now = Date.now();
  const fresh: RawObservation[] = [];

  for (const obs of batch) {
    const key = `${obs.platform}:${obs.platform_post_id}`;
    const lastSeen = seenIds.get(key) ?? 0;
    if (now - lastSeen < DEDUPE_WINDOW_MS) continue;
    seenIds.set(key, now);
    fresh.push(obs);
  }

  if (fresh.length === 0) return;
  console.log('[DISSIPATE D4] postMessage →', fresh.length, 'obs');
  window.postMessage({ type: DISSIPATE_MSG_TYPE, payload: fresh }, window.location.origin || '*');
}

// Keep the seen-ids map from growing unbounded during long sessions
setInterval(() => {
  const cutoff = Date.now() - DEDUPE_WINDOW_MS * 12; // 12-minute TTL
  for (const [key, ts] of seenIds) {
    if (ts < cutoff) seenIds.delete(key);
  }
}, 60_000);

// ── Wrap window.fetch ─────────────────────────────────────────────────────────

const nativeFetch = window.fetch.bind(window);

Object.defineProperty(window, 'fetch', {
  value: async function dissipateWrappedFetch(
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> {
    const response = await nativeFetch(input, init);

    try {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : (input as Request).url;

      const interceptor = interceptorRegistry.resolve(url);
      console.log(
        '[DISSIPATE D2] fetch',
        url.slice(0, 80),
        '| match:',
        interceptor?.platform ?? false
      );
      if (interceptor) {
        response
          .clone()
          .text()
          .then((text: string) => {
            if (!text || !text.startsWith('{')) return; // Skip non-JSON
            const body: unknown = JSON.parse(text);
            const observations = interceptor.parse(body, SESSION_ID);
            if (observations.length > 0) {
              console.log(
                '[DISSIPATE D3] parsed',
                observations.length,
                'observations from',
                url.slice(url.lastIndexOf('/') + 1, url.indexOf('?'))
              );
              deduplicateAndPost(observations);
            }
          })
          .catch(() => {
            // Non-JSON or partial response — expected for non-timeline endpoints
          });
      }
    } catch {
      // Never let our code break the page's fetch
    }

    return response;
  },
  writable: true,
  configurable: true,
});

// ── Wrap XMLHttpRequest ───────────────────────────────────────────────────────
// X.com uses XHR (not fetch) for its GraphQL timeline endpoints.

const nativeXhrOpen = XMLHttpRequest.prototype.open;
const nativeXhrSend = XMLHttpRequest.prototype.send;

type XHRWithMeta = XMLHttpRequest & { _dUrl?: string };

XMLHttpRequest.prototype.open = function (
  this: XHRWithMeta,
  method: string,
  url: string | URL,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ...rest: any[]
): void {
  this._dUrl = typeof url === 'string' ? url : (url as URL).href;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (nativeXhrOpen as any).call(this, method, url, ...rest);
};

XMLHttpRequest.prototype.send = function (
  this: XHRWithMeta,
  body?: Document | XMLHttpRequestBodyInit | null
): void {
  const url = this._dUrl ?? '';
  const interceptor = interceptorRegistry.resolve(url);
  console.log('[DISSIPATE D2x] XHR', url.slice(0, 80), '| match:', interceptor?.platform ?? false);

  if (interceptor) {
    this.addEventListener('load', () => {
      try {
        const text = this.responseText;
        if (!text || !text.startsWith('{')) return; // Skip non-JSON responses
        const data = JSON.parse(text) as unknown;
        const observations = interceptor.parse(data, SESSION_ID);
        if (observations.length > 0) {
          console.log(
            '[DISSIPATE D3x] XHR parsed',
            observations.length,
            'observations from',
            url.slice(
              url.lastIndexOf('/') + 1,
              url.indexOf('?') === -1 ? undefined : url.indexOf('?')
            )
          );
          deduplicateAndPost(observations);
        }
      } catch {
        // Non-JSON or partial response — expected for non-timeline endpoints
      }
    });
  }

  nativeXhrSend.call(this, (body ?? null) as XMLHttpRequestBodyInit | null);
};
