import { Injectable, Logger } from '@nestjs/common';

const X_API_BASE = 'https://api.twitter.com';
const USER_FIELDS = 'id,username,name,created_at,public_metrics,profile_image_url,verified,location';
const MAX_RESULTS = 1000;

export interface XGraphUser {
  id: string;
  username: string;
  name?: string;
  created_at?: string;
  profile_image_url?: string;
  verified?: boolean;
  location?: string;
  public_metrics?: {
    followers_count: number;
    following_count: number;
    tweet_count: number;
    listed_count: number;
  };
}

export type GraphFetchStatus = 'ok' | 'rate_limited' | 'token_expired' | 'error' | 'no_data';

export interface GraphFetchResult {
  status: GraphFetchStatus;
  users: XGraphUser[];
  nextToken?: string | undefined;
  total?: number | undefined;
}

@Injectable()
export class GraphFetcher {
  private readonly logger = new Logger(GraphFetcher.name);

  async fetchFollowers(
    xUserId: string,
    accessToken: string,
    paginationToken?: string,
  ): Promise<GraphFetchResult> {
    return this.fetchGraph(
      `${X_API_BASE}/2/users/${xUserId}/followers`,
      accessToken,
      paginationToken,
    );
  }

  async fetchFollowing(
    xUserId: string,
    accessToken: string,
    paginationToken?: string,
  ): Promise<GraphFetchResult> {
    return this.fetchGraph(
      `${X_API_BASE}/2/users/${xUserId}/following`,
      accessToken,
      paginationToken,
    );
  }

  async refreshToken(
    refreshToken: string,
    clientId: string,
    clientSecret: string,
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

  private async fetchGraph(
    baseUrl: string,
    accessToken: string,
    paginationToken?: string,
  ): Promise<GraphFetchResult> {
    const params = new URLSearchParams({
      max_results: String(MAX_RESULTS),
      'user.fields': USER_FIELDS,
    });

    if (paginationToken) {
      params.set('pagination_token', paginationToken);
    }

    const url = `${baseUrl}?${params.toString()}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 429) {
      this.logger.warn('Rate limited on graph endpoint');
      return { status: 'rate_limited', users: [] };
    }

    if (res.status === 401) {
      return { status: 'token_expired', users: [] };
    }

    if (!res.ok) {
      const body = await res.text();
      this.logger.error(`X API error ${res.status}: ${body}`);
      return { status: 'error', users: [] };
    }

    const json = (await res.json()) as {
      data?: XGraphUser[];
      meta?: {
        next_token?: string;
        result_count?: number;
      };
    };

    if (!json.data || json.data.length === 0) {
      return { status: 'no_data', users: [] };
    }

    return {
      status: 'ok',
      users: json.data,
      nextToken: json.meta?.next_token,
      total: json.meta?.result_count,
    };
  }
}
