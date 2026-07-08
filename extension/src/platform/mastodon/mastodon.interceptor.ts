import type { RawObservation } from '../../shared/types/observation.types';
import type { PlatformType } from '../../shared/types/platform.types';
import type { PlatformInterceptor } from '../interceptor.contract';

import { isMastodonTimelineUrl, parseMastodonTimelineResponse } from './mastodon.api-parser';

/**
 * Mastodon (REST API) network interceptor.
 *
 * Matches the documented timeline REST endpoints Mastodon web clients call and
 * decodes their JSON array of Status entities into RawObservations, using the
 * same field mapping as the Bluesky / X parser.
 */
export class MastodonInterceptor implements PlatformInterceptor {
  readonly platform: PlatformType = 'mastodon';

  matchesUrl(url: string): boolean {
    return isMastodonTimelineUrl(url);
  }

  parse(body: unknown, sessionId: string): RawObservation[] {
    return parseMastodonTimelineResponse(body, sessionId);
  }
}
