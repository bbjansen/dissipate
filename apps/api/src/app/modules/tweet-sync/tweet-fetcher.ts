import { Injectable, Logger } from '@nestjs/common';
import type { XApiTweet, XApiUser, XApiIncludes } from './tweet-transformer';

const X_API_BASE = 'https://api.twitter.com';
const TWEET_FIELDS =
  'created_at,public_metrics,conversation_id,in_reply_to_user_id,referenced_tweets,source,lang,possibly_sensitive,entities,attachments';
const EXPANSIONS = 'referenced_tweets.id,referenced_tweets.id.author_id,attachments.media_keys';
const USER_FIELDS = 'id,username,created_at,public_metrics';
const MEDIA_FIELDS = 'media_key,url,preview_image_url,type';

export interface FetchOptions {
  startTime?: string | undefined;
  sinceId?: string | undefined;
  untilId?: string | undefined;
  paginationToken?: string | undefined;
}

export type FetchStatus = 'ok' | 'rate_limited' | 'token_expired' | 'error' | 'no_data';

export interface FetchResult {
  status: FetchStatus;
  tweets: XApiTweet[];
  includes?: XApiIncludes | undefined;
  authors: Map<string, XApiUser>;
  nextToken?: string | undefined;
  newestId?: string | undefined;
  oldestId?: string | undefined;
}

@Injectable()
export class TweetFetcher {
  private readonly logger = new Logger(TweetFetcher.name);

  async fetchTweets(
    xUserId: string,
    accessToken: string,
    options: FetchOptions
  ): Promise<FetchResult> {
    const url = this.buildUrl(xUserId, options);

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 429) {
      this.logger.warn(`Rate limited for user ${xUserId}`);
      return { status: 'rate_limited', tweets: [], authors: new Map() };
    }

    if (res.status === 401) {
      return { status: 'token_expired', tweets: [], authors: new Map() };
    }

    if (!res.ok) {
      const body = await res.text();
      this.logger.error(`X API error ${res.status} for user ${xUserId}: ${body}`);
      return { status: 'error', tweets: [], authors: new Map() };
    }

    const json = (await res.json()) as {
      data?: XApiTweet[];
      includes?: XApiIncludes;
      meta?: { next_token?: string; newest_id?: string; oldest_id?: string; result_count?: number };
    };

    if (!json.data || json.data.length === 0) {
      return { status: 'no_data', tweets: [], authors: new Map() };
    }

    const authors = new Map<string, XApiUser>();
    if (json.includes?.users) {
      for (const user of json.includes.users) {
        authors.set(user.id, user);
      }
    }

    return {
      status: 'ok',
      tweets: json.data,
      includes: json.includes,
      authors,
      nextToken: json.meta?.next_token,
      newestId: json.meta?.newest_id,
      oldestId: json.meta?.oldest_id,
    };
  }

  async refreshToken(
    refreshToken: string,
    clientId: string,
    clientSecret: string
  ): Promise<{ access_token: string; refresh_token: string; expires_at: number } | null> {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const res = await fetch('https://api.twitter.com/2/oauth2/token', {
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

    if (!res.ok) {
      this.logger.error(`Token refresh failed: ${res.status}`);
      return null;
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    };
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + data.expires_in * 1000,
    };
  }

  private buildUrl(xUserId: string, options: FetchOptions): string {
    const params = new URLSearchParams({
      max_results: '100',
      'tweet.fields': TWEET_FIELDS,
      expansions: EXPANSIONS,
      'user.fields': USER_FIELDS,
      'media.fields': MEDIA_FIELDS,
    });

    if (options.startTime) params.set('start_time', options.startTime);
    if (options.sinceId) params.set('since_id', options.sinceId);
    if (options.untilId) params.set('until_id', options.untilId);
    if (options.paginationToken) params.set('pagination_token', options.paginationToken);

    return `${X_API_BASE}/2/users/${xUserId}/tweets?${params.toString()}`;
  }
}
