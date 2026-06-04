/**
 * URL-shape predicate for the X / Twitter timeline endpoints we want to parse.
 *
 * Kept separate so the interceptor can import a leaf module without dragging
 * in the response-shape parser.
 */

export function isXTimelineUrl(url: string): boolean {
  // GraphQL endpoints — catch ALL graphql responses, filter by content in parser
  // This ensures we never miss renamed/new operations (trending uses various names)
  if (
    url.includes('/i/api/graphql/') ||
    url.includes('api.x.com/graphql/') ||
    url.includes('api.twitter.com/graphql/')
  ) {
    return true;
  }
  // REST API v2 endpoints (explore/trending/guide)
  if (url.includes('/i/api/2/') || url.includes('api.x.com/2/')) {
    return true;
  }
  // REST v1.1 endpoints (legacy trending, search)
  if (url.includes('/i/api/1.1/') || url.includes('api.x.com/1.1/')) {
    return url.includes('/statuses/') || url.includes('/search/') || url.includes('/trends/');
  }
  return false;
}
