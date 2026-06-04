// MAIN world content script — executes in the page's JavaScript context.
// Has NO access to chrome.* extension APIs.
// Communicates with the isolated-world bootstrap.ts bridge via window.postMessage.
import { isXTimelineUrl, parseXTimelineResponse } from '../../platform/twitter/twitter.api-parser';
import type { RawObservation } from '../../shared/types/observation.types';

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

      const matched = isXTimelineUrl(url);
      console.log('[DISSIPATE D2] fetch', url.slice(0, 80), '| match:', matched);
      if (matched) {
        response
          .clone()
          .text()
          .then((text: string) => {
            if (!text || !text.startsWith('{')) return; // Skip non-JSON
            const body: unknown = JSON.parse(text);
            const observations = parseXTimelineResponse(body, SESSION_ID);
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

// max-params: this override matches the native XMLHttpRequest.open signature
// (method, url, async?, user?, password?) — we cannot reduce the arity without
// breaking pages that call open() with 3+ positional args.
// eslint-disable-next-line max-params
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
  const matched = isXTimelineUrl(url);
  console.log('[DISSIPATE D2x] XHR', url.slice(0, 80), '| match:', matched);

  if (matched) {
    this.addEventListener('load', () => {
      try {
        const text = this.responseText;
        if (!text || !text.startsWith('{')) return; // Skip non-JSON responses
        const data = JSON.parse(text) as unknown;
        const observations = parseXTimelineResponse(data, SESSION_ID);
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
