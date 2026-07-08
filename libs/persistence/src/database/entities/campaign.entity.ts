import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import {
  CAMPAIGN_STATUS_VALUES,
  CampaignStatus,
  EDGE_TYPE_VALUES,
  EdgeType,
  PLATFORM_TYPE_VALUES,
  PlatformType,
} from './enums';

@Entity({ name: 'campaigns' })
@Index('idx_campaigns_status', ['status', 'last_activity_at'])
@Index('idx_campaigns_score', ['coordination_score'])
@Index('idx_campaigns_time_range', ['first_activity_at', 'last_activity_at'])
// Note: gin index on platforms (idx_campaigns_platforms) is created via raw SQL migration.
export class Campaign {
  @PrimaryGeneratedColumn('uuid', { name: 'campaign_id' })
  campaign_id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;

  @Column({ name: 'name', type: 'text', nullable: true })
  name: string | null;

  @Column({ name: 'slug', type: 'text', nullable: true, unique: true })
  slug: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: CAMPAIGN_STATUS_VALUES,
    enumName: 'campaign_status',
    default: 'detected',
  })
  status: CampaignStatus;

  @Column({ name: 'first_activity_at', type: 'timestamptz' })
  first_activity_at: Date;

  @Column({ name: 'last_activity_at', type: 'timestamptz' })
  last_activity_at: Date;

  @Column({ name: 'peak_activity_at', type: 'timestamptz', nullable: true })
  peak_activity_at: Date | null;

  @Column({ name: 'duration_hours', type: 'real', nullable: true })
  duration_hours: number | null;

  @Column({ name: 'account_count', type: 'integer', default: 0 })
  account_count: number;

  @Column({ name: 'observation_count', type: 'integer', default: 0 })
  observation_count: number;

  @Column({ name: 'edge_count', type: 'integer', default: 0 })
  edge_count: number;

  @Column({ name: 'platform_count', type: 'smallint', default: 1 })
  platform_count: number;

  @Column({
    name: 'platforms',
    type: 'enum',
    enum: PLATFORM_TYPE_VALUES,
    enumName: 'platform_type',
    array: true,
    default: '{}',
  })
  platforms: PlatformType[];

  @Column({ name: 'primary_narratives', type: 'text', array: true, nullable: true })
  primary_narratives: string[] | null;

  @Column({ name: 'primary_hashtags', type: 'text', array: true, nullable: true })
  primary_hashtags: string[] | null;

  @Column({ name: 'primary_urls', type: 'text', array: true, nullable: true })
  primary_urls: string[] | null;

  @Column({ name: 'target_entities', type: 'text', array: true, nullable: true })
  target_entities: string[] | null;

  @Column({ name: 'languages', type: 'text', array: true, nullable: true })
  languages: string[] | null;

  @Column({
    name: 'coordination_types',
    type: 'enum',
    enum: EDGE_TYPE_VALUES,
    enumName: 'edge_type',
    array: true,
    default: '{}',
  })
  coordination_types: EdgeType[];

  @Column({ name: 'signal_flags', type: 'jsonb', default: () => "'[]'::jsonb" })
  signal_flags: unknown[];

  @Column({ name: 'mean_time_delta_s', type: 'real', nullable: true })
  mean_time_delta_s: number | null;

  @Column({ name: 'coordination_score', type: 'real', default: 0 })
  coordination_score: number;

  @Column({ name: 'confidence_structural', type: 'real', nullable: true })
  confidence_structural: number | null;

  @Column({ name: 'confidence_temporal', type: 'real', nullable: true })
  confidence_temporal: number | null;

  @Column({ name: 'confidence_content', type: 'real', nullable: true })
  confidence_content: number | null;

  @Column({ name: 'confidence_behavioral', type: 'real', nullable: true })
  confidence_behavioral: number | null;

  @Column({ name: 'supersedes_id', type: 'uuid', nullable: true })
  supersedes_id: string | null;

  @Column({ name: 'superseded_by_id', type: 'uuid', nullable: true })
  superseded_by_id: string | null;

  @Column({ name: 'merge_source_ids', type: 'uuid', array: true, nullable: true })
  merge_source_ids: string[] | null;

  @Column({ name: 'detected_by', type: 'text', default: 'system' })
  detected_by: string;

  @Column({ name: 'confirmed_by', type: 'text', nullable: true })
  confirmed_by: string | null;

  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmed_at: Date | null;

  @Column({ name: 'review_notes', type: 'text', nullable: true })
  review_notes: string | null;

  @Column({ name: 'public_summary', type: 'text', nullable: true })
  public_summary: string | null;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  published_at: Date | null;

  @Column({ name: 'report_url', type: 'text', nullable: true })
  report_url: string | null;

  @Column({ name: 'metadata', type: 'text', nullable: true })
  metadata: string | null;

  // Cohesion metrics computed by graph-features (compute_campaign_metrics).
  // Previously ALTER-added at runtime; now migration-owned.
  @Column({ name: 'internal_edge_density', type: 'double precision', default: 0 })
  internal_edge_density: number;

  @Column({ name: 'avg_coordination_score', type: 'double precision', default: 0 })
  avg_coordination_score: number;

  @Column({ name: 'member_edge_count', type: 'integer', default: 0 })
  member_edge_count: number;

  @Column({ name: 'entity_count', type: 'integer', default: 0 })
  entity_count: number;

  @Column({ name: 'top_entities', type: 'jsonb', default: () => "'[]'::jsonb" })
  top_entities: unknown[];
}
