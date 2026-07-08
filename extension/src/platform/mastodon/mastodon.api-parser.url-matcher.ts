/**
 * URL-shape predicate for the Mastodon REST timeline endpoints.
 *
 * Mastodon is a federated network — the same client runs against ANY instance
 * host (mastodon.social, hachyderm.io, infosec.exchange, ...). We therefore
 * match on the documented REST timeline PATH rather than the host so we catch
 * every instance without enumerating them.
 *
 * Timeline endpoints (https://docs.joinmastodon.org/methods/timelines/):
 *   - GET /api/v1/timelines/home      — the authed user's home timeline
 *   - GET /api/v1/timelines/public    — the local/federated public timeline
 *   - GET /api/v1/timelines/tag/:tag  — a hashtag timeline
 *
 * Kept separate so the interceptor can import a leaf module without dragging in
 * the response-shape parser.
 */

const TIMELINE_PATHS = [
  '/api/v1/timelines/home',
  '/api/v1/timelines/public',
  '/api/v1/timelines/tag/',
];

export function isMastodonTimelineUrl(url: string): boolean {
  for (const path of TIMELINE_PATHS) {
    if (url.includes(path)) return true;
  }
  return false;
}
