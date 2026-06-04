import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'collectors' })
@Index('idx_collectors_trust', ['trust_tier', 'trust_score'])
@Index('idx_collectors_active', ['last_active_at'])
export class Collector {
  @PrimaryGeneratedColumn('uuid', { name: 'collector_id' })
  collector_id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;

  @Column({ name: 'api_key_lookup_hash', type: 'text', unique: true })
  api_key_lookup_hash: string;

  @Column({ name: 'display_name', type: 'text', nullable: true })
  display_name: string | null;

  @Column({ name: 'trust_tier', type: 'text', default: 'unverified' })
  trust_tier: string;

  @Column({ name: 'trust_score', type: 'real', default: 0.5 })
  trust_score: number;

  @Column({ name: 'trust_updated_at', type: 'timestamptz', nullable: true })
  trust_updated_at: Date | null;

  @Column({ name: 'total_submissions', type: 'integer', default: 0 })
  total_submissions: number;

  @Column({ name: 'accepted_submissions', type: 'integer', default: 0 })
  accepted_submissions: number;

  @Column({ name: 'rejected_submissions', type: 'integer', default: 0 })
  rejected_submissions: number;

  @Column({ name: 'unique_observations', type: 'integer', default: 0 })
  unique_observations: number;

  @Column({ name: 'acceptance_rate', type: 'real', default: 0.5 })
  acceptance_rate: number;

  @Column({ name: 'consistency_score', type: 'real', default: 0.5 })
  consistency_score: number;

  @Column({ name: 'freshness_score', type: 'real', default: 0.5 })
  freshness_score: number;

  @Column({ name: 'overlap_score', type: 'real', default: 0 })
  overlap_score: number;

  @Column({ name: 'extension_version', type: 'text', nullable: true })
  extension_version: string | null;

  @Column({ name: 'last_active_at', type: 'timestamptz', nullable: true })
  last_active_at: Date | null;

  @Column({ name: 'active', type: 'boolean', default: true })
  active: boolean;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @Column({ name: 'deletion_reason', type: 'text', nullable: true })
  deletion_reason: string | null;

  @Column({ name: 'consecutive_anomalies', type: 'integer', default: 0 })
  consecutive_anomalies: number;

  @Column({ name: 'days_below_threshold', type: 'integer', default: 0 })
  days_below_threshold: number;

  @Column({ name: 'regulatory_hold', type: 'boolean', default: false })
  regulatory_hold: boolean;

  /**
   * Per-collector differential-privacy daily budget override.
   * `null` means "use the global DP_EPSILON_DAILY_CAP". A positive
   * numeric value caps this collector's daily epsilon spend at that
   * amount instead.
   */
  @Column({
    name: 'dp_epsilon_daily_cap',
    type: 'numeric',
    precision: 14,
    scale: 6,
    nullable: true,
  })
  dp_epsilon_daily_cap: string | null;
}
