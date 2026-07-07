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

  // Graph-metric columns. Written by the graph-features worker (PageRank,
  // eigenvector centrality, clique/degree metrics) and read by the
  // ml-ensemble worker's feature query. Previously ALTER-added at runtime by
  // the workers, which drifted from this schema and left them absent on a
  // fresh DB — ml_score failed on `column a.pagerank does not exist`. Now
  // owned here as the single source of truth.
  @Column({ name: 'pagerank', type: 'double precision', default: 0 })
  pagerank: number;

  @Column({ name: 'eigenvector_centrality', type: 'double precision', default: 0 })
  eigenvector_centrality: number;

  @Column({ name: 'posting_entropy', type: 'double precision', default: 0 })
  posting_entropy: number;

  @Column({ name: 'hashtag_entropy', type: 'double precision', default: 0 })
  hashtag_entropy: number;

  @Column({ name: 'clique_score', type: 'double precision', default: 0 })
  clique_score: number;

  @Column({ name: 'clustering_coefficient', type: 'double precision', default: 0 })
  clustering_coefficient: number;

  @Column({ name: 'behavioral_drift', type: 'double precision', default: 0 })
  behavioral_drift: number;

  @Column({ name: 'acf_lag1', type: 'double precision', default: 0 })
  acf_lag1: number;

  @Column({ name: 'degree_centrality', type: 'integer', default: 0 })
  degree_centrality: number;

  @Column({ name: 'co_timing_degree', type: 'integer', default: 0 })
  co_timing_degree: number;

  @Column({ name: 'co_content_degree', type: 'integer', default: 0 })
  co_content_degree: number;

  @Column({ name: 'identity_cluster_id', type: 'text', nullable: true })
  identity_cluster_id: string | null;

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
