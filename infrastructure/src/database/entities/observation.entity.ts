import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import {
  OBSERVATION_TYPE_VALUES,
  ObservationType,
  PLATFORM_TYPE_VALUES,
  PlatformType,
  SENTIMENT_LABEL_VALUES,
  SentimentLabel,
  STEGO_TRIAGE_VALUES,
  StegoTriage,
} from './enums';

/**
 * `observations` is a TimescaleDB hypertable partitioned by `observed_at`.
 * The composite unique index (platform, platform_post_id, observed_at)
 * must include the partition key — created via raw SQL migration as
 * `uq_observations_platform_post`. Conversion to a hypertable also happens
 * in a raw SQL migration; TypeORM does not manage hypertable lifecycle.
 *
 * Non-btree indexes (hash on text_hash, gin on hashtags) are also created
 * in raw SQL migrations rather than via TypeORM decorators.
 */
@Entity({ name: 'observations' })
@Index('idx_obs_platform_author', ['platform', 'platform_author_id', 'observed_at'])
@Index('idx_obs_type_time', ['obs_type', 'observed_at'])
@Index('idx_obs_author_time', ['platform_author_id', 'observed_at'])
export class Observation {
  @PrimaryGeneratedColumn('uuid', { name: 'observation_id' })
  observation_id: string;

  @Column({ name: 'observed_at', type: 'timestamptz' })
  observed_at: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;

  @Column({
    name: 'platform',
    type: 'enum',
    enum: PLATFORM_TYPE_VALUES,
    enumName: 'platform_type',
  })
  platform: PlatformType;

  @Column({ name: 'platform_post_id', type: 'text' })
  platform_post_id: string;

  @Column({ name: 'platform_author_id', type: 'text' })
  platform_author_id: string;

  @Column({ name: 'first_seen_at', type: 'timestamptz' })
  first_seen_at: Date;

  @Column({ name: 'last_seen_at', type: 'timestamptz' })
  last_seen_at: Date;

  @Column({
    name: 'obs_type',
    type: 'enum',
    enum: OBSERVATION_TYPE_VALUES,
    enumName: 'observation_type',
  })
  obs_type: ObservationType;

  @Column({ name: 'language', type: 'text', nullable: true })
  language: string | null;

  @Column({ name: 'text_excerpt', type: 'text', nullable: true })
  text_excerpt: string | null;

  @Column({ name: 'text_hash', type: 'text', nullable: true })
  text_hash: string | null;

  @Column({ name: 'text_length', type: 'integer', nullable: true })
  text_length: number | null;

  @Column({ name: 'cc_who', type: 'text', nullable: true })
  cc_who: string | null;

  @Column({ name: 'cc_whom', type: 'text', nullable: true })
  cc_whom: string | null;

  @Column({ name: 'cc_citing', type: 'text', nullable: true })
  cc_citing: string | null;

  @Column({
    name: 'cc_sentiment',
    type: 'enum',
    enum: SENTIMENT_LABEL_VALUES,
    enumName: 'sentiment_label',
    default: 'unknown',
    nullable: true,
  })
  cc_sentiment: SentimentLabel | null;

  @Column({ name: 'cascade_depth', type: 'smallint', default: 0, nullable: true })
  cascade_depth: number | null;

  @Column({ name: 'cascade_root_id', type: 'uuid', nullable: true })
  cascade_root_id: string | null;

  @Column({ name: 'reply_to_id', type: 'text', nullable: true })
  reply_to_id: string | null;

  @Column({ name: 'repost_of_id', type: 'text', nullable: true })
  repost_of_id: string | null;

  @Column({ name: 'likes', type: 'integer', nullable: true })
  likes: number | null;

  @Column({ name: 'reposts', type: 'integer', nullable: true })
  reposts: number | null;

  @Column({ name: 'replies', type: 'integer', nullable: true })
  replies: number | null;

  @Column({ name: 'quotes', type: 'integer', nullable: true })
  quotes: number | null;

  @Column({ name: 'views', type: 'integer', nullable: true })
  views: number | null;

  @Column({ name: 'bookmarks', type: 'integer', nullable: true })
  bookmarks: number | null;

  @Column({ name: 'media_count', type: 'smallint', default: 0, nullable: true })
  media_count: number | null;

  @Column({ name: 'has_url', type: 'boolean', default: false, nullable: true })
  has_url: boolean | null;

  @Column({ name: 'has_media', type: 'boolean', default: false, nullable: true })
  has_media: boolean | null;

  @Column({ name: 'hashtags', type: 'text', array: true, nullable: true })
  hashtags: string[] | null;

  @Column({ name: 'urls', type: 'text', array: true, nullable: true })
  urls: string[] | null;

  @Column({
    name: 'stego_flag',
    type: 'enum',
    enum: STEGO_TRIAGE_VALUES,
    enumName: 'stego_triage',
    default: 'not_checked',
    nullable: true,
  })
  stego_flag: StegoTriage | null;

  @Column({ name: 'stego_score', type: 'real', nullable: true })
  stego_score: number | null;

  @Column({ name: 'stego_checked_at', type: 'timestamptz', nullable: true })
  stego_checked_at: Date | null;

  @Column({ name: 'collector_count', type: 'smallint', default: 1, nullable: true })
  collector_count: number | null;

  @Column({ name: 'first_collector_id', type: 'uuid' })
  first_collector_id: string;

  @Column({ name: 'dp_epsilon', type: 'real' })
  dp_epsilon: number;

  @Column({ name: 'source_app', type: 'text', nullable: true })
  source_app: string | null;

  @Column({ name: 'conversation_id', type: 'text', nullable: true })
  conversation_id: string | null;

  @Column({ name: 'possibly_sensitive', type: 'boolean', nullable: true })
  possibly_sensitive: boolean | null;

  @Column({ name: 'media_keys', type: 'text', array: true, nullable: true })
  media_keys: string[] | null;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @Column({ name: 'deletion_reason', type: 'text', nullable: true })
  deletion_reason: string | null;

  @Column({ name: 'platform_data', type: 'text', nullable: true })
  platform_data: string | null;
}
