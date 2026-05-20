import { Injectable } from '@nestjs/common';
import { and, eq, gte, isNull, isNotNull } from 'drizzle-orm';
import { BaseRepository } from '../../../../../../libs/common/database/base.repository';
import { communityUsers } from '../../../../../../infrastructure/database/schema/community-users.schema';

export type CommunityUser = typeof communityUsers.$inferSelect;

const CACHE_TTL_MS = 60_000; // 60 seconds

@Injectable()
export class XAuthRepository extends BaseRepository {
  protected readonly cachePrefix = 'community-user';

  async findByXUserId(xUserId: string): Promise<CommunityUser | null> {
    return this.cached<CommunityUser | null>(`x-user-id:${xUserId}`, CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(communityUsers)
        .where(eq(communityUsers.x_user_id, xUserId))
        .limit(1);
      return row ?? null;
    });
  }

  async findById(id: string): Promise<CommunityUser | null> {
    return this.cached<CommunityUser | null>(`id:${id}`, CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(communityUsers)
        .where(eq(communityUsers.id, id))
        .limit(1);
      return row ?? null;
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
    const updateSet = {
      x_handle: data.x_handle,
      x_display_name: data.x_display_name,
      x_avatar_url: data.x_avatar_url,
      x_banner_url: data.x_banner_url,
      x_bio: data.x_bio,
      x_location: data.x_location,
      x_website_url: data.x_website_url,
      x_verified: data.x_verified,
      x_account_type: data.x_account_type,
      x_pinned_tweet_id: data.x_pinned_tweet_id,
      x_followers_count: data.x_followers_count,
      x_following_count: data.x_following_count,
      x_tweet_count: data.x_tweet_count,
      x_listed_count: data.x_listed_count,
      x_likes_count: data.x_likes_count,
      x_account_created_at: data.x_account_created_at,
      x_profile_synced_at: data.x_profile_synced_at,
      x_tokens_encrypted: data.x_tokens_encrypted,
      updated_at: new Date(),
    };

    const [row] = await this.db
      .insert(communityUsers)
      .values(data)
      .onConflictDoUpdate({
        target: communityUsers.x_user_id,
        set: updateSet,
      })
      .returning();

    await this.invalidate(`x-user-id:${data.x_user_id}`);
    await this.invalidate(`id:${row!.id}`);

    return row!;
  }

  async updatePreferences(
    id: string,
    preferences: Record<string, unknown>,
  ): Promise<CommunityUser | null> {
    const [updated] = await this.db
      .update(communityUsers)
      .set({
        preferences,
        updated_at: new Date(),
      })
      .where(eq(communityUsers.id, id))
      .returning();

    if (updated) {
      await this.invalidate(`id:${id}`);
      await this.invalidate(`x-user-id:${updated.x_user_id}`);
    }

    return updated ?? null;
  }

  async registerCollector(
    userId: string,
    keyHash: string,
  ): Promise<CommunityUser | null> {
    const [updated] = await this.db
      .update(communityUsers)
      .set({
        collector_key_hash: keyHash,
        collector_tier: 1,
        updated_at: new Date(),
      })
      .where(eq(communityUsers.id, userId))
      .returning();

    if (updated) {
      await this.invalidate(`id:${userId}`);
      await this.invalidate(`x-user-id:${updated.x_user_id}`);
    }

    return updated ?? null;
  }

  async findTier2PlusUsers(): Promise<CommunityUser[]> {
    return this.db
      .select()
      .from(communityUsers)
      .where(
        and(
          gte(communityUsers.collector_tier, 2),
          isNull(communityUsers.tweet_sync_error),
          isNotNull(communityUsers.x_tokens_encrypted),
        )
      );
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
    await this.db
      .update(communityUsers)
      .set({ ...state, updated_at: new Date() })
      .where(eq(communityUsers.id, id));
    await this.invalidate(`id:${id}`);
  }
}
