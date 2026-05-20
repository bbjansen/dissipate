import { XApiTweet, XApiUser, XApiIncludes } from './tweet-transformer';

const X_API_BASE = 'https://api.twitter.com';

const TWEET_FIELDS = [
  'created_at',
  'public_metrics',
  'conversation_id',
  'in_reply_to_user_id',
  'referenced_tweets',
  'source',
  'lang',
  'possibly_sensitive',
  'entities',
  'attachments',
].join(',');

const EXPANSIONS = [
  'referenced_tweets.id',
  'referenced_tweets.id.author_id',
  'attachments.media_keys',
].join(',');

const USER_FIELDS = ['id', 'username', 'created_at', 'public_metrics'].join(',');

const MEDIA_FIELDS = ['media_key', 'url', 'preview_image_url', 'type'].join(',');

export interface FetchOptions {
  startTime?: string;
  sinceId?: string;
  untilId?: string;
  paginationToken?: string;
}

export type FetchStatus = 'ok' | 'rate_limited' | 'token_expired' | 'error' | 'no_data';

export interface FetchResult {
  status: FetchStatus;
  tweets: XApiTweet[];
  includes?: XApiIncludes;
  authors: Map<string, XApiUser>;
  nextToken?: string;
  newestId?: string;
  oldestId?: string;
}

export class TweetFetcher {
  async fetchTweets(
    xUserId: string,
    accessToken: string,
    options: FetchOptions = {},
  ): Promise<FetchResult> {
    const url = this.buildUrl(xUserId, options);

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
    } catch (err) {
      return {
        status: 'error',
        tweets: [],
        authors: new Map(),
      };
    }

    if (response.status === 429) {
      return {
        status: 'rate_limited',
        tweets: [],
        authors: new Map(),
      };
    }

    if (response.status === 401) {
      return {
        status: 'token_expired',
        tweets: [],
        authors: new Map(),
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        tweets: [],
        authors: new Map(),
      };
    }

    let body: any;
    try {
      body = await response.json();
    } catch {
      return {
        status: 'error',
        tweets: [],
        authors: new Map(),
      };
    }

    const tweets: XApiTweet[] = body.data ?? [];
    if (tweets.length === 0) {
      return {
        status: 'no_data',
        tweets: [],
        authors: new Map(),
      };
    }

    const includes: XApiIncludes | undefined = body.includes;
    const authors = new Map<string, XApiUser>();

    if (includes?.users) {
      for (const user of includes.users) {
        authors.set(user.id, user);
      }
    }

    const newestId = body.meta?.newest_id ?? tweets[0]?.id;
    const oldestId = body.meta?.oldest_id ?? tweets[tweets.length - 1]?.id;
    const nextToken: string | undefined = body.meta?.next_token;

    const result: FetchResult = {
      status: 'ok',
      tweets,
      authors,
      newestId,
      oldestId,
    };
    if (includes) result.includes = includes;
    if (nextToken) result.nextToken = nextToken;
    return result;
  }

  async refreshToken(
    refreshToken: string,
    clientId: string,
    clientSecret: string,
  ): Promise<{ access_token: string; refresh_token: string; expires_in: number } | null> {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    let response: Response;
    try {
      response = await fetch(`${X_API_BASE}/2/oauth2/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${credentials}`,
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
        }).toString(),
      });
    } catch {
      return null;
    }

    if (!response.ok) {
      return null;
    }

    try {
      const body = await response.json() as { access_token: string; refresh_token: string; expires_in: number };
      return {
        access_token: body.access_token,
        refresh_token: body.refresh_token,
        expires_in: body.expires_in,
      };
    } catch {
      return null;
    }
  }

  private buildUrl(xUserId: string, options: FetchOptions): string {
    const url = new URL(`${X_API_BASE}/2/users/${xUserId}/tweets`);

    url.searchParams.set('tweet.fields', TWEET_FIELDS);
    url.searchParams.set('expansions', EXPANSIONS);
    url.searchParams.set('user.fields', USER_FIELDS);
    url.searchParams.set('media.fields', MEDIA_FIELDS);
    url.searchParams.set('max_results', '100');

    if (options.startTime) {
      url.searchParams.set('start_time', options.startTime);
    }
    if (options.sinceId) {
      url.searchParams.set('since_id', options.sinceId);
    }
    if (options.untilId) {
      url.searchParams.set('until_id', options.untilId);
    }
    if (options.paginationToken) {
      url.searchParams.set('pagination_token', options.paginationToken);
    }

    return url.toString();
  }
}
