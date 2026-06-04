import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { computeApiKeyLookupHash } from '@dissipate/crypto/api-key-hash';
import { XAuthRepository, type CommunityUser } from './x-auth.repository.js';
import { XTokenCrypto, type XTokens } from './x-token.crypto.js';
import type { XUserProfile } from './x-api.client.js';

export interface UpsertedXUser {
  user: CommunityUser;
}

/**
 * Facade in front of {@link XAuthRepository} + {@link XTokenCrypto} +
 * the `API_KEY_LOOKUP_PEPPER` setting. Per spec §3.2 the orchestrator
 * (`XAuthService`) deliberately does NOT touch the repo, crypto, or
 * pepper directly — every persistence path goes through this gateway so
 * the service stays under the 3-business-dep cap and so encryption is
 * not duplicated across split paths.
 *
 * One-class-facade pattern, exempt from §DI Rule 3 per spec §3.2 note.
 */
@Injectable()
export class XUserGateway {
  private readonly apiKeyPepper: string;

  constructor(
    private readonly repo: XAuthRepository,
    private readonly crypto: XTokenCrypto,
    configService: ConfigService
  ) {
    this.apiKeyPepper = configService.getOrThrow<string>('API_KEY_LOOKUP_PEPPER');
  }

  async upsertFromProfile(profile: XUserProfile, tokens: XTokens): Promise<UpsertedXUser> {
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
      x_tokens_encrypted: this.crypto.encryptTokens(tokens),
      x_account_type: profile.verified_type ?? 'personal',
      x_pinned_tweet_id: profile.pinned_tweet_id ?? null,
      x_listed_count: profile.public_metrics?.listed_count ?? null,
      x_likes_count: profile.public_metrics?.like_count ?? null,
      x_account_created_at: profile.created_at ? new Date(profile.created_at) : null,
      x_profile_synced_at: new Date(),
    });
    return { user };
  }

  async findById(id: string): Promise<CommunityUser | null> {
    return this.repo.findById(id);
  }

  async updatePreferences(id: string, preferences: Record<string, unknown>): Promise<void> {
    await this.repo.updatePreferences(id, preferences);
  }

  async registerCollector(userId: string): Promise<{ collector_key: string }> {
    const key = `dsp_col_${randomBytes(24).toString('hex')}`;
    const lookupHash = computeApiKeyLookupHash(key, this.apiKeyPepper);
    await this.repo.registerCollector(userId, lookupHash);
    return { collector_key: key };
  }
}
