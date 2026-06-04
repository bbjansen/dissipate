/* eslint-disable max-lines, max-params, @typescript-eslint/no-explicit-any -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import Redis from 'ioredis';
import { REDIS_AUTH_CONNECTION } from '@dissipate/persistence/database/tokens';
import { TokenService } from '@dissipate/common/services/token.service';
import { computeApiKeyLookupHash } from '@dissipate/crypto/api-key-hash';
import { XAuthRepository, CommunityUser } from './x-auth.repository';

const OAUTH_STATE_TTL = 300; // 5 minutes
const ONE_TIME_CODE_TTL = 60; // 1 minute
const X_SCOPES = 'users.read tweet.read follows.read offline.access';
const X_AUTHORIZE_URL = 'https://twitter.com/i/oauth2/authorize';
const X_TOKEN_URL = 'https://api.twitter.com/2/oauth2/token';
const X_USER_URL = 'https://api.twitter.com/2/users/me';
const X_USER_FIELDS =
  'id,username,name,profile_image_url,profile_banner_url,description,location,url,verified,verified_type,pinned_tweet_id,public_metrics,created_at';

interface XTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

interface XUserProfile {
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

@Injectable()
export class XAuthService {
  private readonly logger = new Logger(XAuthService.name);
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly callbackUrl: string;
  private readonly dashboardUrl: string;
  private readonly encryptionKey: Buffer;
  private readonly apiKeyPepper: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly repo: XAuthRepository,
    private readonly tokenService: TokenService,
    private readonly jwtService: JwtService,
    @Inject(REDIS_AUTH_CONNECTION) private readonly redis: Redis
  ) {
    this.clientId = this.configService.getOrThrow<string>('X_CLIENT_ID');
    this.clientSecret = this.configService.getOrThrow<string>('X_CLIENT_SECRET');
    this.callbackUrl = this.configService.getOrThrow<string>('X_CALLBACK_URL');
    this.dashboardUrl = this.configService.getOrThrow<string>('DASHBOARD_URL');
    this.encryptionKey = Buffer.from(
      this.configService.getOrThrow<string>('X_TOKEN_ENCRYPTION_KEY'),
      'hex'
    );
    this.apiKeyPepper = this.configService.getOrThrow<string>('API_KEY_LOOKUP_PEPPER');
  }

  async generateAuthUrl(): Promise<string> {
    const state = uuidv4();
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = await this.generateCodeChallenge(codeVerifier);

    await this.redis.set(
      `x-oauth:${state}`,
      JSON.stringify({ code_verifier: codeVerifier }),
      'EX',
      OAUTH_STATE_TTL
    );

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

  async handleCallback(code: string, state: string): Promise<string> {
    const stored = await this.redis.get(`x-oauth:${state}`);
    if (!stored) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    await this.redis.del(`x-oauth:${state}`);

    const { code_verifier } = JSON.parse(stored);

    const xTokens = await this.exchangeCodeForTokens(code, code_verifier);
    const profile = await this.fetchXProfile(xTokens.access_token);

    const user = await this.repo.upsertByXUserId({
      x_user_id: profile.id,
      x_handle: profile.username,
      x_display_name: profile.name,
      x_avatar_url: profile.profile_image_url ?? null,
      x_banner_url: profile.profile_banner_url ?? null,
      x_bio: profile.description ?? null,
      x_location: profile.location ?? null,
      x_website_url: profile.url ?? null,
      x_verified: profile.verified ?? null,
      x_followers_count: profile.public_metrics?.followers_count ?? null,
      x_following_count: profile.public_metrics?.following_count ?? null,
      x_tweet_count: profile.public_metrics?.tweet_count ?? null,
      x_tokens_encrypted: this.encryptTokens(xTokens),
      x_account_type: profile.verified_type ?? 'personal',
      x_pinned_tweet_id: profile.pinned_tweet_id ?? null,
      x_listed_count: profile.public_metrics?.listed_count ?? null,
      x_likes_count: profile.public_metrics?.like_count ?? null,
      x_account_created_at: profile.created_at ? new Date(profile.created_at) : null,
      x_profile_synced_at: new Date(),
    });

    const tokens = await this.tokenService.issueTokenPair({
      sub: user.id,
      role: user.role as any,
      trust_score_band: 'C',
      extraClaims: {
        x_handle: user.x_handle,
        collector_tier: user.collector_tier,
      },
    });

    const otc = uuidv4();
    await this.redis.set(`x-otc:${otc}`, JSON.stringify(tokens), 'EX', ONE_TIME_CODE_TTL);

    return `${this.dashboardUrl}/auth/x/callback?code=${otc}`;
  }

  async exchangeOneTimeCode(
    code: string
  ): Promise<{ access_token: string; refresh_token: string } | null> {
    const stored = await this.redis.get(`x-otc:${code}`);
    if (!stored) return null;

    await this.redis.del(`x-otc:${code}`);
    return JSON.parse(stored);
  }

  async refresh(refreshToken: string): Promise<{ access_token: string; refresh_token: string }> {
    let payload: { sub: string; jti: string };
    try {
      payload = this.jwtService.verify(refreshToken, { algorithms: ['RS256'] });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const userId = await this.tokenService.validateRefreshJti(payload.jti);
    if (!userId) {
      throw new UnauthorizedException('Refresh token revoked or expired');
    }

    await this.tokenService.rotateRefresh(payload.jti);

    const user = await this.repo.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return this.tokenService.issueTokenPair({
      sub: user.id,
      role: user.role as any,
      trust_score_band: 'C',
      extraClaims: {
        x_handle: user.x_handle,
        collector_tier: user.collector_tier,
      },
    });
  }

  async logout(jti: string): Promise<void> {
    await this.tokenService.revokeAccess(jti);
  }

  async getProfile(userId: string): Promise<CommunityUser | null> {
    return this.repo.findById(userId);
  }

  async updatePreferences(userId: string, preferences: Record<string, unknown>): Promise<void> {
    await this.repo.updatePreferences(userId, preferences);
  }

  async registerCollector(userId: string): Promise<{ collector_key: string }> {
    const key = `dsp_col_${randomBytes(24).toString('hex')}`;
    const lookupHash = computeApiKeyLookupHash(key, this.apiKeyPepper);
    await this.repo.registerCollector(userId, lookupHash);
    return { collector_key: key };
  }

  encryptTokens(tokens: XTokens): string {
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(tokens), 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  decryptTokens(encrypted: string): XTokens {
    const parts = encrypted.split(':');
    const iv = Buffer.from(parts[0]!, 'hex');
    const tag = Buffer.from(parts[1]!, 'hex');
    const data = Buffer.from(parts[2]!, 'hex');
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  }

  private async exchangeCodeForTokens(code: string, codeVerifier: string): Promise<XTokens> {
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

  private async fetchXProfile(accessToken: string): Promise<XUserProfile> {
    const url = `${X_USER_URL}?user.fields=${X_USER_FIELDS}`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const text = await response.text();
      this.logger.error(`X profile fetch failed: ${response.status} ${text}`);
      throw new UnauthorizedException('Failed to fetch X user profile');
    }

    const json = (await response.json()) as { data: XUserProfile };
    return json.data;
  }

  private async generateCodeChallenge(verifier: string): Promise<string> {
    const encoder = new TextEncoder();
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(verifier));
    return Buffer.from(digest).toString('base64url');
  }
}
