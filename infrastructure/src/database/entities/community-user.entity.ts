import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'community_users' })
@Index('idx_community_users_x_user_id', ['x_user_id'])
@Index('idx_community_users_x_handle', ['x_handle'])
@Index('idx_community_users_collector_tier', ['collector_tier'])
export class CommunityUser {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  // X identity
  @Column({ name: 'x_user_id', type: 'text', unique: true })
  x_user_id: string;

  @Column({ name: 'x_handle', type: 'text' })
  x_handle: string;

  @Column({ name: 'x_display_name', type: 'text', nullable: true })
  x_display_name: string | null;

  @Column({ name: 'x_avatar_url', type: 'text', nullable: true })
  x_avatar_url: string | null;

  @Column({ name: 'x_banner_url', type: 'text', nullable: true })
  x_banner_url: string | null;

  @Column({ name: 'x_bio', type: 'text', nullable: true })
  x_bio: string | null;

  @Column({ name: 'x_location', type: 'text', nullable: true })
  x_location: string | null;

  @Column({ name: 'x_website_url', type: 'text', nullable: true })
  x_website_url: string | null;

  @Column({ name: 'x_verified', type: 'boolean', nullable: true })
  x_verified: boolean | null;

  @Column({ name: 'x_account_type', type: 'text', nullable: true })
  x_account_type: string | null;

  @Column({ name: 'x_pinned_tweet_id', type: 'text', nullable: true })
  x_pinned_tweet_id: string | null;

  // X metrics
  @Column({ name: 'x_followers_count', type: 'integer', nullable: true })
  x_followers_count: number | null;

  @Column({ name: 'x_following_count', type: 'integer', nullable: true })
  x_following_count: number | null;

  @Column({ name: 'x_tweet_count', type: 'integer', nullable: true })
  x_tweet_count: number | null;

  @Column({ name: 'x_listed_count', type: 'integer', nullable: true })
  x_listed_count: number | null;

  @Column({ name: 'x_likes_count', type: 'integer', nullable: true })
  x_likes_count: number | null;

  // X account metadata
  @Column({ name: 'x_account_created_at', type: 'timestamptz', nullable: true })
  x_account_created_at: Date | null;

  @Column({ name: 'x_profile_synced_at', type: 'timestamptz', nullable: true })
  x_profile_synced_at: Date | null;

  // X tokens (encrypted at rest)
  @Column({ name: 'x_tokens_encrypted', type: 'text' })
  x_tokens_encrypted: string;

  // Dissipate identity
  @Column({ name: 'role', type: 'text', default: 'community' })
  role: string;

  @Column({ name: 'collector_key_hash', type: 'text', nullable: true })
  collector_key_hash: string | null;

  @Column({ name: 'collector_tier', type: 'smallint', default: 0 })
  collector_tier: number;

  @Column({ name: 'token_balance', type: 'integer', default: 0 })
  token_balance: number;

  @Column({ name: 'preferences', type: 'jsonb', default: () => "'{}'::jsonb" })
  preferences: Record<string, unknown>;

  // Tweet sync state
  @Column({ name: 'tweet_sync_cursor', type: 'text', nullable: true })
  tweet_sync_cursor: string | null;

  @Column({ name: 'tweet_backfill_cursor', type: 'text', nullable: true })
  tweet_backfill_cursor: string | null;

  @Column({ name: 'tweet_backfill_complete', type: 'boolean', default: false })
  tweet_backfill_complete: boolean;

  @Column({ name: 'tweet_last_synced_at', type: 'timestamptz', nullable: true })
  tweet_last_synced_at: Date | null;

  @Column({ name: 'tweet_sync_error', type: 'text', nullable: true })
  tweet_sync_error: string | null;

  // Graph sync state
  @Column({ name: 'graph_last_synced_at', type: 'timestamptz', nullable: true })
  graph_last_synced_at: Date | null;

  @Column({ name: 'graph_sync_error', type: 'text', nullable: true })
  graph_sync_error: string | null;

  // Timestamps
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;
}
