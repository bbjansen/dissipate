import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { PLATFORM_TYPE_VALUES, PlatformType } from './enums';

@Entity({ name: 'accounts' })
@Index('idx_accounts_platform_author', ['platform', 'platform_author_id'])
@Index('idx_accounts_last_seen', ['last_seen_at'])
@Index('idx_accounts_trust_score', ['trust_score_current'])
export class Account {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'platform_author_id', type: 'text', unique: true })
  platform_author_id: string;

  @Column({
    name: 'platform',
    type: 'enum',
    enum: PLATFORM_TYPE_VALUES,
    enumName: 'platform_type',
  })
  platform: PlatformType;

  @Column({ name: 'first_seen_at', type: 'timestamptz' })
  first_seen_at: Date;

  @Column({ name: 'last_seen_at', type: 'timestamptz' })
  last_seen_at: Date;

  @Column({ name: 'observation_count', type: 'integer', default: 0 })
  observation_count: number;

  @Column({
    name: 'trust_score_current',
    type: 'decimal',
    precision: 5,
    scale: 4,
    nullable: true,
  })
  trust_score_current: string | null;

  @Column({ name: 'automation_score', type: 'real', nullable: true })
  automation_score: number | null;

  @Column({ name: 'coordination_score', type: 'real', nullable: true })
  coordination_score: number | null;

  @Column({ name: 'posting_regularity', type: 'real', nullable: true })
  posting_regularity: number | null;

  @Column({ name: 'avg_post_interval_s', type: 'integer', nullable: true })
  avg_post_interval_s: number | null;

  @Column({ name: 'burst_score', type: 'real', nullable: true })
  burst_score: number | null;

  @Column({ name: 'entropy', type: 'real', nullable: true })
  entropy: number | null;

  @Column({ name: 'cascade_depth_avg', type: 'real', nullable: true })
  cascade_depth_avg: number | null;

  @Column({ name: 'cascade_speed_avg', type: 'real', nullable: true })
  cascade_speed_avg: number | null;

  @Column({ name: 'freshness_score', type: 'real', nullable: true })
  freshness_score: number | null;

  @Column({ name: 'overlap_score', type: 'real', nullable: true })
  overlap_score: number | null;

  @Column({ name: 'last_active_at', type: 'timestamptz', nullable: true })
  last_active_at: Date | null;

  @Column({ name: 'last_scored_at', type: 'timestamptz', nullable: true })
  last_scored_at: Date | null;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @Column({ name: 'deletion_reason', type: 'text', nullable: true })
  deletion_reason: string | null;

  // pgvector column — TypeORM 0.3.27+ native 'vector' type. Runtime mapping
  // via the `pgvector` npm package. `select: false` keeps it out of default
  // SELECTs since it's only read by the similarity-search code paths.
  @Column({ type: 'vector', length: 128, nullable: true, select: false })
  profile_embedding: number[] | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;
}
