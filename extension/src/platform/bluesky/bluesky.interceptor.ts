import type { RawObservation } from '../../shared/types/observation.types';
import type { PlatformType } from '../../shared/types/platform.types';
import type { PlatformInterceptor } from '../interceptor.contract';

import { isBlueskyFeedUrl, parseBlueskyFeedResponse } from './bluesky.api-parser';

/**
 * Bluesky (AT Protocol XRPC) network interceptor.
 *
 * Matches the feed XRPC endpoints bsky.app calls and decodes their JSON into
 * RawObservations, using the same field mapping as the X / Twitter parser.
 */
export class BlueskyInterceptor implements PlatformInterceptor {
  readonly platform: PlatformType = 'bluesky';

  matchesUrl(url: string): boolean {
    return isBlueskyFeedUrl(url);
  }

  parse(body: unknown, sessionId: string): RawObservation[] {
    return parseBlueskyFeedResponse(body, sessionId);
  }
}
