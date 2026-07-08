import type { RawObservation } from '../shared/types/observation.types';

import type { PlatformInterceptor } from './interceptor.contract';

/**
 * Registry of network-interception parsers.
 *
 * Mirrors the simple register/resolve style of `platform.registry.ts` but keyed
 * on URL-shape predicates rather than hostnames — a single page (e.g. bsky.app)
 * may fetch from several hosts (bsky.social, *.bsky.network, public.api.bsky.app),
 * so URL matching is more robust than hostname matching for the API path.
 */
const INTERCEPTORS: PlatformInterceptor[] = [];

export const interceptorRegistry = {
  /** Register a platform interceptor. Registration order is match priority. */
  register(interceptor: PlatformInterceptor): void {
    INTERCEPTORS.push(interceptor);
  },

  /**
   * Resolve the first registered interceptor whose URL predicate accepts `url`.
   * Returns null when no interceptor matches.
   */
  resolve(url: string): PlatformInterceptor | null {
    for (const interceptor of INTERCEPTORS) {
      if (interceptor.matchesUrl(url)) return interceptor;
    }
    return null;
  },

  /**
   * Convenience dispatch: resolve the interceptor for `url` and parse `body`.
   * Returns an empty array when no interceptor matches the URL.
   */
  parse(url: string, body: unknown, sessionId: string): RawObservation[] {
    const interceptor = interceptorRegistry.resolve(url);
    if (!interceptor) return [];
    return interceptor.parse(body, sessionId);
  },
};
