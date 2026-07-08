/**
 * URL-shape predicate for the Bluesky (AT Protocol XRPC) feed endpoints.
 *
 * bsky.app fetches its timeline/author-feed/custom-feed data from XRPC endpoints
 * served by several hosts (the user's PDS on *.bsky.network, bsky.social, and
 * the public appview at public.api.bsky.app). We match on the XRPC method path
 * rather than the host so we catch every feed source without enumerating hosts.
 *
 * Kept separate so the interceptor can import a leaf module without dragging in
 * the response-shape parser.
 */

const FEED_XRPC_METHODS = [
  '/xrpc/app.bsky.feed.getTimeline',
  '/xrpc/app.bsky.feed.getAuthorFeed',
  '/xrpc/app.bsky.feed.getFeed',
];

export function isBlueskyFeedUrl(url: string): boolean {
  for (const method of FEED_XRPC_METHODS) {
    if (url.includes(method)) return true;
  }
  return false;
}
