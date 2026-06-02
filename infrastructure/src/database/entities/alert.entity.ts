import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'alerts' })
@Index('idx_alerts_severity', ['severity', 'created_at'])
@Index('idx_alerts_type', ['type', 'created_at'])
@Index('idx_alerts_created', ['created_at'])
export class Alert {
  @PrimaryGeneratedColumn('uuid', { name: 'alert_id' })
  alert_id: string;

  @Column({ name: 'type', type: 'text' })
  type: string;

  @Column({ name: 'severity', type: 'text' })
  severity: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'body', type: 'text', nullable: true })
  body: string | null;

  @Column({ name: 'account_id', type: 'text', nullable: true })
  account_id: string | null;

  @Column({ name: 'campaign_id', type: 'uuid', nullable: true })
  campaign_id: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @Column({ name: 'acknowledged_at', type: 'timestamptz', nullable: true })
  acknowledged_at: Date | null;

  @Column({ name: 'acknowledged_by', type: 'uuid', nullable: true })
  acknowledged_by: string | null;

  @Column({ name: 'dismissed_at', type: 'timestamptz', nullable: true })
  dismissed_at: Date | null;

  @Column({ name: 'dismissed_by', type: 'uuid', nullable: true })
  dismissed_by: string | null;
}
