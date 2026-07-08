import type { RawObservation } from '../shared/types/observation.types';
import type { PlatformType } from '../shared/types/platform.types';

/**
 * A pluggable per-platform network-interception parser.
 *
 * The MAIN world interceptor wraps fetch/XHR and, for every response, asks the
 * interceptor registry to find the first PlatformInterceptor whose `matchesUrl`
 * predicate accepts the request URL, then hands the parsed JSON `body` to that
 * interceptor's `parse` method.
 *
 * This mirrors the DOM-side `PlatformAdapter` contract but operates on JSON API
 * responses (X GraphQL, Bluesky AT Protocol XRPC, ...) instead of the live DOM.
 */
export interface PlatformInterceptor {
  /** The platform this interceptor produces observations for. */
  readonly platform: PlatformType;

  /**
   * URL-shape predicate. Returns true when a network request URL belongs to a
   * feed/timeline endpoint this interceptor knows how to parse. Must be fast and
   * side-effect free — it is called on every fetch/XHR the page makes.
   */
  matchesUrl(url: string): boolean;

  /**
   * Decode a parsed JSON response body into flat RawObservations. Returns an
   * empty array when the body is not a feed response this interceptor
   * recognizes (e.g. an unrelated endpoint that happened to match the URL
   * predicate). Must never throw.
   */
  parse(body: unknown, sessionId: string): RawObservation[];
}
