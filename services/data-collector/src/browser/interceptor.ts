import type { Page, Response as PlaywrightResponse } from 'playwright';
import type { GraphQLEndpoint } from '../parser/tweet.parser.js';

const ENDPOINT_NAMES: GraphQLEndpoint[] = [
  'SearchTimeline',
  'UserTweets',
  'UserTweetsAndReplies',
  'HomeTimeline',
  'HomeLatestTimeline',
  'TweetDetail',
];

const GRAPHQL_PATH_RE =
  /^https:\/\/(?:x|twitter)\.com\/i\/api\/graphql\/[^/]+\/(\w+)/;

export interface EndpointMatch {
  endpoint: GraphQLEndpoint;
  url: string;
}

export function matchEndpoint(url: string): EndpointMatch | null {
  const m = GRAPHQL_PATH_RE.exec(url);
  if (!m) return null;

  const name = m[1];
  if (!ENDPOINT_NAMES.includes(name as GraphQLEndpoint)) return null;

  return { endpoint: name as GraphQLEndpoint, url };
}

export type TweetHandler = (
  responseJson: unknown,
  endpoint: GraphQLEndpoint,
) => void;

export function attachInterceptor(
  page: Page,
  handler: TweetHandler,
): void {
  page.on('response', async (response: PlaywrightResponse) => {
    const url = response.url();
    const match = matchEndpoint(url);
    if (!match) return;

    if (response.status() !== 200) return;

    try {
      const json = await response.json();
      handler(json, match.endpoint);
    } catch {
      // Response body not available or not JSON
    }
  });
}
