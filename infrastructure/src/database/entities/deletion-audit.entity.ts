import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'deletion_audits' })
export class DeletionAudit {
  @PrimaryGeneratedColumn('uuid', { name: 'deletion_audit_id' })
  deletion_audit_id: string;

  @CreateDateColumn({ name: 'requested_at', type: 'timestamptz' })
  requested_at: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date | null;

  @Column({ name: 'collector_id', type: 'uuid' })
  collector_id: string;

  @Column({ name: 'reason', type: 'text', nullable: true })
  reason: string | null;

  @Column({ name: 'immediate', type: 'boolean', default: false })
  immediate: boolean;

  @Column({ name: 'regulatory_hold', type: 'boolean', default: false })
  regulatory_hold: boolean;

  @Column({ name: 'observations_soft_deleted', type: 'integer', default: 0 })
  observations_soft_deleted: number;

  @Column({ name: 'observations_hard_deleted', type: 'integer', default: 0 })
  observations_hard_deleted: number;

  @Column({ name: 'events_tombstoned', type: 'integer', default: 0 })
  events_tombstoned: number;

  @Column({
    name: 'affected_campaigns',
    type: 'text',
    array: true,
    default: () => "'{}'",
  })
  affected_campaigns: string[];

  @Column({ name: 'status', type: 'text', default: 'pending' })
  status: string;

  @Column({ name: 'operator_notes', type: 'text', nullable: true })
  operator_notes: string | null;
}
