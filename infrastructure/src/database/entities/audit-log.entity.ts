import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'audit_log' })
@Index('idx_audit_log_actor_id', ['actor_id'])
@Index('idx_audit_log_action_type', ['action'])
@Index('idx_audit_log_resource_type', ['resource_type'])
@Index('idx_audit_log_created_at', ['created_at'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'actor_id', type: 'text' })
  actor_id: string;

  @Column({ name: 'actor_email', type: 'text', nullable: true })
  actor_email: string | null;

  @Column({ name: 'actor_role', type: 'text', default: 'system' })
  actor_role: string;

  @Column({ name: 'action', type: 'text' })
  action: string;

  @Column({ name: 'resource_type', type: 'text', nullable: true })
  resource_type: string | null;

  @Column({ name: 'resource_id', type: 'text', nullable: true })
  resource_id: string | null;

  @Column({ name: 'details', type: 'jsonb', default: () => "'{}'::jsonb" })
  details: Record<string, unknown>;

  @Column({ name: 'ip_address', type: 'text', nullable: true })
  ip_address: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
