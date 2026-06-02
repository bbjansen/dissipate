import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'campaign_audit_log' })
@Index('idx_audit_log_campaign', ['campaign_id', 'created_at'])
@Index('idx_audit_log_action', ['action'])
@Index('idx_audit_log_actor', ['actor_id'])
export class CampaignAuditLog {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'campaign_id', type: 'uuid' })
  campaign_id: string;

  @Column({ name: 'action', type: 'text' })
  action: string;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actor_id: string | null;

  @Column({ name: 'actor_role', type: 'text', nullable: true })
  actor_role: string | null;

  @Column({ name: 'details', type: 'jsonb', nullable: true })
  details: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
