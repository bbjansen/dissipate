import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { XTokens } from './x-token.crypto.js';

const X_AUTHORIZE_URL = 'https://twitter.com/i/oauth2/authorize';
const X_TOKEN_URL = 'https://api.twitter.com/2/oauth2/token';
const X_USER_URL = 'https://api.twitter.com/2/users/me';
const X_USER_FIELDS =
  'id,username,name,profile_image_url,profile_banner_url,description,location,url,verified,verified_type,pinned_tweet_id,public_metrics,created_at';
const X_SCOPES = 'users.read tweet.read follows.read offline.access';

export interface XUserProfile {
  id: string;
  username: string;
  name: string;
  profile_image_url?: string;
  profile_banner_url?: string;
  description?: string;
  location?: string;
  url?: string;
  verified?: boolean;
  verified_type?: string;
  pinned_tweet_id?: string;
  public_metrics?: {
    followers_count: number;
    following_count: number;
    tweet_count: number;
    listed_count: number;
    like_count: number;
  };
  created_at?: string;
}

/**
 * Thin wrapper around the X (Twitter) OAuth2 + v2 user endpoints. All
 * HTTP I/O against the X API is funnelled through this class so retry
 * policy, telemetry, and error mapping live in one place.
 */
@Injectable()
export class XApiClient {
  private readonly logger = new Logger(XApiClient.name);
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly callbackUrl: string;

  constructor(configService: ConfigService) {
    this.clientId = configService.getOrThrow<string>('X_CLIENT_ID');
    this.clientSecret = configService.getOrThrow<string>('X_CLIENT_SECRET');
    this.callbackUrl = configService.getOrThrow<string>('X_CALLBACK_URL');
  }

  buildAuthorizeUrl(state: string, codeChallenge: string): string {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: this.callbackUrl,
      scope: X_SCOPES,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    return `${X_AUTHORIZE_URL}?${params.toString()}`;
  }

  async generateCodeChallenge(verifier: string): Promise<string> {
    const encoder = new TextEncoder();
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(verifier));
    return Buffer.from(digest).toString('base64url');
  }

  async exchangeCodeForTokens(code: string, codeVerifier: string): Promise<XTokens> {
    const credentials = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.callbackUrl,
      code_verifier: codeVerifier,
    });

    const response = await fetch(X_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${credentials}`,
      },
      body: body.toString(),
    });

    if (!response.ok) {
      const text = await response.text();
      this.logger.error(`X token exchange failed: ${response.status} ${text}`);
      throw new UnauthorizedException('Failed to exchange code for X tokens');
    }

    const data = (await response.json()) as {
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

  async fetchProfile(accessToken: string): Promise<XUserProfile> {
    const url = `${X_USER_URL}?user.fields=${X_USER_FIELDS}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      const text = await response.text();
      this.logger.error(`X profile fetch failed: ${response.status} ${text}`);
      throw new UnauthorizedException('Failed to fetch X user profile');
    }

    const json = (await response.json()) as { data: XUserProfile };
    return json.data;
  }
}
