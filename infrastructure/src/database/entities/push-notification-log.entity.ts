import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'push_notification_log' })
@Index('idx_push_log_user', ['user_id', 'created_at'])
@Index('idx_push_log_status', ['status', 'created_at'])
@Index('idx_push_log_alert_type', ['alert_type', 'created_at'])
export class PushNotificationLog {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  user_id: string;

  @Column({ name: 'alert_type', type: 'text' })
  alert_type: string;

  @Column({ name: 'entity_id', type: 'text', nullable: true })
  entity_id: string | null;

  @Column({ name: 'severity', type: 'text' })
  severity: string;

  @Column({ name: 'channel', type: 'text' })
  channel: string;

  @Column({ name: 'status', type: 'text', default: 'pending' })
  status: string;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  delivered_at: Date | null;

  @Column({ name: 'clicked_at', type: 'timestamptz', nullable: true })
  clicked_at: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
