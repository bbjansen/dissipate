import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Periodic graph-wide snapshot blobs written by the graph-features batch
 * job. Previously created via runtime `CREATE TABLE IF NOT EXISTS`; now
 * migration-owned (OwnRemainingRuntimeSchema).
 *
 * Note: integer/SERIAL PK (not the repo's usual uuid) — matches the
 * original runtime definition to avoid rewriting existing rows.
 */
@Entity({ name: 'graph_snapshots' })
export class GraphSnapshot {
  @PrimaryGeneratedColumn({ name: 'id', type: 'int' })
  id: number;

  @Column({ name: 'snapshot_data', type: 'jsonb' })
  snapshot_data: unknown;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
