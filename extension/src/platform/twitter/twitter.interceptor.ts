import type { RawObservation } from '../../shared/types/observation.types';
import type { PlatformType } from '../../shared/types/platform.types';
import type { PlatformInterceptor } from '../interceptor.contract';

import { isXTimelineUrl, parseXTimelineResponse } from './twitter.api-parser';

/**
 * Wraps the existing X / Twitter timeline parser as a PlatformInterceptor.
 *
 * This is a thin adapter — the URL predicate (`isXTimelineUrl`) and the parsing
 * logic (`parseXTimelineResponse`) are the exact same functions the interceptor
 * called directly before the registry refactor, so X behavior is preserved
 * byte-for-byte.
 */
export class TwitterInterceptor implements PlatformInterceptor {
  readonly platform: PlatformType = 'x_twitter';

  matchesUrl(url: string): boolean {
    return isXTimelineUrl(url);
  }

  parse(body: unknown, sessionId: string): RawObservation[] {
    return parseXTimelineResponse(body, sessionId);
  }
}
