import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'shield_audit_events' })
@Index('idx_shield_audit_user_created', ['user_id', 'created_at'])
@Index('idx_shield_audit_rule_type', ['rule_type', 'created_at'])
@Index('idx_shield_audit_created_at', ['created_at'])
export class ShieldAuditEvent {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  user_id: string;

  @Column({ name: 'post_id_hash', type: 'text' })
  post_id_hash: string;

  @Column({ name: 'rule_id', type: 'text' })
  rule_id: string;

  @Column({ name: 'rule_type', type: 'text' })
  rule_type: string;

  @Column({ name: 'action', type: 'text' })
  action: string;

  @Column({ name: 'matched_value', type: 'text', nullable: true })
  matched_value: string | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @CreateDateColumn({ name: 'received_at', type: 'timestamptz' })
  received_at: Date;
}
