import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { XAuthRepository, type CommunityUser } from './x-auth.repository.js';
import { XTokenCrypto, type XTokens } from './x-token.crypto.js';

const X_TOKEN_URL = 'https://api.twitter.com/2/oauth2/token';

export type RefreshFailureMarker = 'tweet_sync_error' | 'graph_sync_error';

export interface RefreshRequest {
  user: CommunityUser;
  refreshToken: string;
  /**
   * Which `community_users` column gets stamped with `'token_revoked'`
   * when the X API rejects the refresh token. Tweet-sync and
   * graph-sync use separate error columns so a stuck graph scan
   * doesn't block the tweet flow.
   */
  failureMarker: RefreshFailureMarker;
}

/**
 * Shared "refresh an X OAuth refresh token, persist the new pair,
 * stamp the failure marker on revoke" path. Lifted from the
 * duplicated implementations on TweetSyncService + GraphScanner per
 * spec §6 Q2 — single source of truth.
 *
 * Returns the new access token on success, or `null` when the refresh
 * was rejected (and the failure marker has already been persisted).
 */
@Injectable()
export class XCommunityTokenRefresher {
  private readonly logger = new Logger(XCommunityTokenRefresher.name);
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(
    configService: ConfigService,
    private readonly repo: XAuthRepository,
    private readonly crypto: XTokenCrypto
  ) {
    this.clientId = configService.getOrThrow<string>('X_CLIENT_ID');
    this.clientSecret = configService.getOrThrow<string>('X_CLIENT_SECRET');
  }

  async refresh(request: RefreshRequest): Promise<string | null> {
    const newTokens = await this.exchangeRefresh(request.refreshToken);
    if (!newTokens) {
      await this.repo.updateSyncState(request.user.id, {
        [request.failureMarker]: 'token_revoked',
      });
      this.logger.warn(`Token revoked for user ${request.user.id}`);
      return null;
    }

    const encrypted = this.crypto.encryptTokens(newTokens);
    await this.repo.updateSyncState(request.user.id, { x_tokens_encrypted: encrypted });
    return newTokens.access_token;
  }

  private async exchangeRefresh(refreshToken: string): Promise<XTokens | null> {
    const credentials = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    const res = await fetch(X_TOKEN_URL, {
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
      this.logger.error(`X token refresh failed: ${res.status}`);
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
}
