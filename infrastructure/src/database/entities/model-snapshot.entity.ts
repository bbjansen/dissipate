import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'model_snapshots' })
@Index('idx_model_snapshots_model_type', ['model_type'])
@Index('idx_model_snapshots_active', ['model_type', 'is_active'])
export class ModelSnapshot {
  @PrimaryGeneratedColumn('uuid', { name: 'snapshot_id' })
  snapshot_id: string;

  @Column({ name: 'model_type', type: 'text' })
  model_type: string;

  @Column({ name: 'checkpoint_at', type: 'timestamptz' })
  checkpoint_at: Date;

  @Column({ name: 'weights_location', type: 'text' })
  weights_location: string;

  @Column({ name: 'validation_f1', type: 'real' })
  validation_f1: number;

  @Column({ name: 'is_active', type: 'boolean', default: false })
  is_active: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
