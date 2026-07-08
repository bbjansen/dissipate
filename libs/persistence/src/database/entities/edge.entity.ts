import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

import { EDGE_TYPE_VALUES, EdgeType, PLATFORM_TYPE_VALUES, PlatformType } from './enums';

@Entity({ name: 'edges' })
// Unique dedup key: the graph worker upserts one edge per
// (source, target, platform, edge_type) and accumulates weight via
// `ON CONFLICT ... DO UPDATE`. Without this unique index every upsert
// failed with "no unique or exclusion constraint matching the ON CONFLICT
// specification" and the edges table stayed empty.
@Index(
  'uq_edges_dedup',
  ['source_platform_author_id', 'target_platform_author_id', 'platform', 'edge_type'],
  {
    unique: true,
  }
)
@Index('idx_edges_source', ['source_platform_author_id', 'created_at'])
@Index('idx_edges_target', ['target_platform_author_id', 'created_at'])
@Index('idx_edges_type', ['edge_type', 'created_at'])
@Index('idx_edges_window', ['window_start', 'window_end'])
export class Edge {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'source_platform_author_id', type: 'text' })
  source_platform_author_id: string;

  @Column({ name: 'target_platform_author_id', type: 'text' })
  target_platform_author_id: string;

  @Column({
    name: 'platform',
    type: 'enum',
    enum: PLATFORM_TYPE_VALUES,
    enumName: 'platform_type',
  })
  platform: PlatformType;

  @Column({
    name: 'edge_type',
    type: 'enum',
    enum: EDGE_TYPE_VALUES,
    enumName: 'edge_type',
  })
  edge_type: EdgeType;

  @Column({ name: 'weight', type: 'decimal', precision: 8, scale: 6 })
  weight: string;

  @Column({ name: 'window_start', type: 'timestamptz' })
  window_start: Date;

  @Column({ name: 'window_end', type: 'timestamptz' })
  window_end: Date;

  @Column({ name: 'ccm_score', type: 'real', nullable: true })
  ccm_score: number | null;

  @Column({ name: 'campaign_id', type: 'uuid', nullable: true })
  campaign_id: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
