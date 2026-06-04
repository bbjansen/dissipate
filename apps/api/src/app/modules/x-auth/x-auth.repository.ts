import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual, IsNull, Not } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { Collector } from '@dissipate/infrastructure/database/entities/collector.entity';
import { CommunityUser } from '@dissipate/infrastructure/database/entities/community-user.entity';

export type { CommunityUser };

const CACHE_TTL_MS = 60_000; // 60 seconds

@Injectable()
export class XAuthRepository extends BaseRepository {
  protected readonly cachePrefix = 'community-user';

  constructor(
    @InjectRepository(CommunityUser) private readonly repo: Repository<CommunityUser>,
    @InjectRepository(Collector) private readonly collectors: Repository<Collector>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async findByXUserId(xUserId: string): Promise<CommunityUser | null> {
    return this.cached<CommunityUser | null>(`x-user-id:${xUserId}`, CACHE_TTL_MS, async () => {
      return this.repo.findOne({ where: { x_user_id: xUserId } });
    });
  }

  async findById(id: string): Promise<CommunityUser | null> {
    return this.cached<CommunityUser | null>(`id:${id}`, CACHE_TTL_MS, async () => {
      return this.repo.findOne({ where: { id } });
    });
  }

  async upsertByXUserId(data: {
    x_user_id: string;
    x_handle: string;
    x_display_name?: string | null;
    x_avatar_url?: string | null;
    x_banner_url?: string | null;
    x_bio?: string | null;
    x_location?: string | null;
    x_website_url?: string | null;
    x_verified?: boolean | null;
    x_account_type?: string | null;
    x_pinned_tweet_id?: string | null;
    x_followers_count?: number | null;
    x_following_count?: number | null;
    x_tweet_count?: number | null;
    x_listed_count?: number | null;
    x_likes_count?: number | null;
    x_account_created_at?: Date | null;
    x_profile_synced_at?: Date | null;
    x_tokens_encrypted: string;
    role?: string;
    preferences?: Record<string, unknown>;
  }): Promise<CommunityUser> {
    const updateSet: Partial<CommunityUser> = {
      x_handle: data.x_handle,
      x_display_name: data.x_display_name ?? null,
      x_avatar_url: data.x_avatar_url ?? null,
      x_banner_url: data.x_banner_url ?? null,
      x_bio: data.x_bio ?? null,
      x_location: data.x_location ?? null,
      x_website_url: data.x_website_url ?? null,
      x_verified: data.x_verified ?? null,
      x_account_type: data.x_account_type ?? null,
      x_pinned_tweet_id: data.x_pinned_tweet_id ?? null,
      x_followers_count: data.x_followers_count ?? null,
      x_following_count: data.x_following_count ?? null,
      x_tweet_count: data.x_tweet_count ?? null,
      x_listed_count: data.x_listed_count ?? null,
      x_likes_count: data.x_likes_count ?? null,
      x_account_created_at: data.x_account_created_at ?? null,
      x_profile_synced_at: data.x_profile_synced_at ?? null,
      x_tokens_encrypted: data.x_tokens_encrypted,
      updated_at: new Date(),
    };

    await this.repo
      .createQueryBuilder()
      .insert()
      .into(CommunityUser)
      .values(data as QueryDeepPartialEntity<CommunityUser>)
      .orUpdate(Object.keys(updateSet), ['x_user_id'])
      .execute();

    const row = await this.repo.findOne({ where: { x_user_id: data.x_user_id } });

    await this.invalidate(`x-user-id:${data.x_user_id}`);
    if (row) {
      await this.invalidate(`id:${row.id}`);
    }

    return row!;
  }

  async updatePreferences(
    id: string,
    preferences: Record<string, unknown>,
  ): Promise<CommunityUser | null> {
    await this.repo.update(
      { id },
      {
        preferences,
        updated_at: new Date(),
      } as QueryDeepPartialEntity<CommunityUser>,
    );
    const updated = await this.repo.findOne({ where: { id } });

    if (updated) {
      await this.invalidate(`id:${id}`);
      await this.invalidate(`x-user-id:${updated.x_user_id}`);
    }

    return updated ?? null;
  }

  async registerCollector(
    userId: string,
    apiKeyLookupHash: string,
  ): Promise<CommunityUser | null> {
    const user = await this.repo.findOne({ where: { id: userId } });
    if (!user) return null;

    const collector = await this.collectors.save(
      this.collectors.create({
        api_key_lookup_hash: apiKeyLookupHash,
        display_name: user.x_handle,
      }),
    );

    await this.repo.update(
      { id: userId },
      {
        collector_id: collector.collector_id,
        collector_tier: 1,
        updated_at: new Date(),
      },
    );
    const updated = await this.repo.findOne({ where: { id: userId } });

    if (updated) {
      await this.invalidate(`id:${userId}`);
      await this.invalidate(`x-user-id:${updated.x_user_id}`);
    }

    return updated ?? null;
  }

  async findTier2PlusUsers(): Promise<CommunityUser[]> {
    return this.repo.find({
      where: {
        collector_tier: MoreThanOrEqual(2),
        tweet_sync_error: IsNull(),
        x_tokens_encrypted: Not(IsNull()),
      },
    });
  }

  async updateSyncState(
    id: string,
    state: {
      tweet_sync_cursor?: string | null;
      tweet_backfill_cursor?: string | null;
      tweet_backfill_complete?: boolean;
      tweet_last_synced_at?: Date;
      tweet_sync_error?: string | null;
      graph_last_synced_at?: Date;
      graph_sync_error?: string | null;
      x_tokens_encrypted?: string;
    },
  ): Promise<void> {
    await this.repo.update({ id }, { ...state, updated_at: new Date() } as QueryDeepPartialEntity<CommunityUser>);
    await this.invalidate(`id:${id}`);
  }
}
